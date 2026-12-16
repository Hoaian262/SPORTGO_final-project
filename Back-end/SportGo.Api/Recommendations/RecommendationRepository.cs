using System.Data;
using Dapper;
using SportGo.Api.Repositories;

namespace SportGo.Api.Recommendations;

internal static class RecommendationRepository
{
    // Aggregate each source separately so multiple slots or reviews never multiply orders.
    private const string Sql = """
        WITH history AS (
            SELECT id, venue_id, created_at
            FROM public.bookings
            WHERE customer_id = @customerId::uuid AND status IN ('confirmed', 'completed')
        ), booked AS (
            SELECT venue_id, count(*) AS orders, max(created_at) AS latest
            FROM history GROUP BY venue_id
        ), ranked_sports AS (
            SELECT c.sport_id, row_number() OVER (
                ORDER BY count(DISTINCT h.id) DESC, max(h.created_at) DESC, c.sport_id
            ) AS priority
            FROM history h
            JOIN public.booking_items i ON i.booking_id = h.id
            JOIN public.court_slots slot ON slot.id = i.slot_id
            JOIN public.courts c ON c.id = slot.court_id
            GROUP BY c.sport_id
        ), favorites AS (
            SELECT venue_id, created_at FROM public.wishlists
            WHERE customer_id = @customerId::uuid
        ), popular AS (
            SELECT venue_id, count(*) AS orders
            FROM public.bookings
            WHERE status IN ('confirmed', 'completed')
            GROUP BY venue_id
        ), ratings AS (
            SELECT venue_id, avg(rating)::numeric AS score, count(*)::int AS reviews
            FROM public.reviews WHERE is_visible GROUP BY venue_id
        ), active AS (
            SELECT c.venue_id, min(c.base_price) AS price,
                   min(rs.priority) AS sport_priority
            FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
            LEFT JOIN ranked_sports rs ON rs.sport_id = c.sport_id
            WHERE c.is_active AND s.is_active
            GROUP BY c.venue_id
        )
        SELECT v.id, v.name, v.slug, v.address, v.ward, v.district, v.city,
               v.cover_image AS CoverImage, a.price AS MinimumPrice,
               r.score AS AverageRating, coalesce(r.reviews, 0) AS ReviewCount,
               coalesce(p.orders, 0) AS BookingCount
        FROM public.venues v JOIN active a ON a.venue_id = v.id
        LEFT JOIN favorites f ON f.venue_id = v.id
        LEFT JOIN booked b ON b.venue_id = v.id
        LEFT JOIN popular p ON p.venue_id = v.id
        LEFT JOIN ratings r ON r.venue_id = v.id
        WHERE public.is_public_venue(v.id)
        -- A venue keeps only its highest priority. A heart never breaks a booking tie.
        ORDER BY CASE WHEN b.venue_id IS NOT NULL THEN 1
                      WHEN f.venue_id IS NOT NULL THEN 2
                      WHEN a.sport_priority IS NOT NULL THEN 3 ELSE 4 END,
                 b.orders DESC NULLS LAST, b.latest DESC NULLS LAST,
                 CASE WHEN b.venue_id IS NULL THEN f.created_at END DESC NULLS LAST,
                 CASE WHEN b.venue_id IS NULL AND f.venue_id IS NULL
                      THEN a.sport_priority END NULLS LAST,
                 CASE WHEN f.venue_id IS NULL AND NOT EXISTS (SELECT FROM history)
                           AND EXISTS (SELECT FROM favorites) THEN p.orders END DESC NULLS LAST,
                 r.score DESC NULLS LAST, r.reviews DESC NULLS LAST,
                 CASE WHEN NOT EXISTS (SELECT FROM history) AND NOT EXISTS (SELECT FROM favorites)
                      THEN p.orders END DESC NULLS LAST, v.id
        LIMIT 6
        """;

    // The homepage counter covers the full catalog even when no recommendations qualify.
    private const string CountSql = """
        SELECT count(*)::int FROM public.venues v
        WHERE public.is_public_venue(v.id) AND EXISTS (
            SELECT FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
            WHERE c.venue_id = v.id AND c.is_active AND s.is_active
        )
        """;

    internal static async Task<(IEnumerable<VenueSummary> Items, int Total)> GetAsync(
        IDbConnection connection, Guid? customerId, CancellationToken token)
    {
        var command = new CommandDefinition(Sql + ";" + CountSql, new { customerId }, cancellationToken: token);
        using var results = await connection.QueryMultipleAsync(command);
        var items = await results.ReadAsync<VenueSummary>();
        return (items, await results.ReadSingleAsync<int>());
    }
}
