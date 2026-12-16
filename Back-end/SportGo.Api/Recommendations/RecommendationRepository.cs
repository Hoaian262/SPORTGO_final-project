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
        ), top_sport AS (
            SELECT c.sport_id
            FROM history h
            JOIN public.booking_items i ON i.booking_id = h.id
            JOIN public.court_slots slot ON slot.id = i.slot_id
            JOIN public.courts c ON c.id = slot.court_id
            GROUP BY c.sport_id
            ORDER BY count(DISTINCT h.id) DESC, max(h.created_at) DESC, c.sport_id
            LIMIT 1
        ), favorites AS (
            SELECT venue_id, created_at FROM public.wishlists WHERE customer_id = @customerId::uuid
        ), popular AS (
            SELECT venue_id, count(*) AS orders
            FROM public.bookings
            WHERE status IN ('confirmed', 'completed')
              AND NOT EXISTS (SELECT FROM history) AND EXISTS (SELECT FROM favorites)
            GROUP BY venue_id
        ), ratings AS (
            SELECT venue_id, avg(rating)::numeric AS score, count(*)::int AS reviews
            FROM public.reviews WHERE is_visible GROUP BY venue_id
        ), active AS (
            SELECT c.venue_id, min(c.base_price) AS price,
                   bool_or(c.sport_id = (SELECT sport_id FROM top_sport)) AS same_sport
            FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
            WHERE c.is_active AND s.is_active
            GROUP BY c.venue_id
        )
        SELECT v.id, v.name, v.slug, v.address, v.ward, v.district, v.city,
               v.cover_image AS CoverImage, a.price AS MinimumPrice,
               r.score AS AverageRating, coalesce(r.reviews, 0) AS ReviewCount,
               count(*) OVER ()::int AS Total
        FROM public.venues v JOIN active a ON a.venue_id = v.id
        LEFT JOIN favorites f ON f.venue_id = v.id
        LEFT JOIN booked b ON b.venue_id = v.id
        LEFT JOIN popular p ON p.venue_id = v.id
        LEFT JOIN ratings r ON r.venue_id = v.id
        WHERE public.is_public_venue(v.id)
        ORDER BY CASE WHEN f.venue_id IS NOT NULL THEN 1
                      WHEN b.venue_id IS NOT NULL THEN 2
                      WHEN a.same_sport THEN 3 ELSE 4 END,
                 f.created_at DESC NULLS LAST,
                 CASE WHEN f.venue_id IS NULL THEN b.orders END DESC NULLS LAST,
                 CASE WHEN f.venue_id IS NULL THEN b.latest END DESC NULLS LAST,
                 CASE WHEN f.venue_id IS NULL THEN p.orders END DESC NULLS LAST,
                 r.score DESC NULLS LAST, r.reviews DESC NULLS LAST, v.id
        LIMIT 6
        """;

    internal static async Task<(IEnumerable<VenueSummary> Items, int Total)> GetAsync(
        IDbConnection connection, Guid? customerId, CancellationToken token)
    {
        var total = 0;
        var command = new CommandDefinition(Sql, new { customerId }, cancellationToken: token);
        var items = await connection.QueryAsync<VenueSummary, int, VenueSummary>(command,
            (venue, count) => { total = count; return venue; }, splitOn: "Total");
        return (items, total);
    }
}
