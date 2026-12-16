using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record FavoriteVenue(Guid Id, string Name, string Address, string? CoverImage,
    decimal? MinimumPrice, decimal? AverageRating, int ReviewCount, long BookingCount);

public sealed class CustomerRepository(DbConnectionFactory database)
{
    public async Task<IEnumerable<FavoriteVenue>> WishlistAsync(Guid customerId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<FavoriteVenue>(new CommandDefinition("""
            SELECT v.id, v.name, v.address, v.cover_image AS CoverImage,
                   (SELECT min(c.base_price) FROM public.courts c
                    WHERE c.venue_id = v.id AND c.is_active) AS MinimumPrice,
                   (SELECT avg(r.rating)::numeric FROM public.reviews r
                    WHERE r.venue_id = v.id AND r.is_visible) AS AverageRating,
                   (SELECT count(*)::int FROM public.reviews r
                    WHERE r.venue_id = v.id AND r.is_visible) AS ReviewCount,
                   (SELECT count(*) FROM public.bookings b WHERE b.venue_id = v.id
                    AND b.status IN ('confirmed', 'completed')) AS BookingCount
            FROM public.wishlists w JOIN public.venues v ON v.id = w.venue_id
            WHERE w.customer_id = @customerId AND public.is_public_venue(v.id)
            ORDER BY w.created_at DESC, v.id
            """, new { customerId }, cancellationToken: cancellationToken));
    }

    public async Task<bool> SaveVenueAsync(Guid customerId, Guid venueId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            WITH eligible AS (SELECT id FROM public.venues WHERE id = @venueId AND public.is_public_venue(id)),
            inserted AS (
                INSERT INTO public.wishlists (customer_id, venue_id)
                SELECT @customerId, id FROM eligible ON CONFLICT DO NOTHING
            )
            SELECT EXISTS (SELECT 1 FROM eligible)
            """, new { customerId, venueId }, cancellationToken: cancellationToken));
    }

    public async Task RemoveVenueAsync(Guid customerId, Guid venueId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition("""
            DELETE FROM public.wishlists WHERE customer_id = @customerId AND venue_id = @venueId
            """, new { customerId, venueId }, cancellationToken: cancellationToken));
    }

    public async Task<Guid?> CreateReviewAsync(Guid customerId, Guid bookingId, int rating,
        string? comment, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<Guid?>(new CommandDefinition("""
            INSERT INTO public.reviews (customer_id, booking_id, venue_id, rating, comment)
            SELECT b.customer_id, b.id, b.venue_id, @rating, @comment
            FROM public.bookings b WHERE b.id = @bookingId AND b.customer_id = @customerId
              AND b.status IN ('confirmed', 'completed')
              AND EXISTS (SELECT 1 FROM public.booking_items i WHERE i.booking_id = b.id)
              AND NOT EXISTS (SELECT 1 FROM public.booking_items i
                              WHERE i.booking_id = b.id AND i.end_at > now())
              AND EXISTS (SELECT 1 FROM public.payments p
                          WHERE p.booking_id = b.id AND p.status = 'success')
            ON CONFLICT (booking_id) DO NOTHING RETURNING id
            """, new { customerId, bookingId, rating, comment }, cancellationToken: cancellationToken));
    }
}
