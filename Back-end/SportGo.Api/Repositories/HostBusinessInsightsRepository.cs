using System.Data;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record HostBusinessMetrics(int Bookings, int PreviousBookings, int CancelledBookings,
    int PendingBookings, decimal CollectedAmount, decimal PreviousCollectedAmount,
    int SuccessfulPayments, int AvailableSlots, int BookedSlots);
public sealed record HostBusinessBand(string Name, int Total, int Booked);
public sealed record HostBusinessVenue(string Name, decimal CollectedAmount, int Payments);
public sealed record HostBusinessSnapshot(HostBusinessMetrics Metrics,
    IReadOnlyList<HostBusinessBand> Bands, IReadOnlyList<HostBusinessVenue> Venues);

public sealed class HostBusinessInsightsRepository(DbConnectionFactory database)
{
    public async Task<HostBusinessSnapshot> ReadAsync(Guid hostId, DateTimeOffset start,
        DateTimeOffset end, int days, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        using var rows = await connection.QueryMultipleAsync(new CommandDefinition("""
            WITH owned_venues AS (
                SELECT id FROM public.venues WHERE host_id = @hostId
            ), booking_stats AS (
                SELECT count(*) FILTER (WHERE b.created_at >= @start)::int AS current_count,
                       count(*) FILTER (WHERE b.created_at < @start)::int AS previous_count,
                       count(*) FILTER (WHERE b.created_at >= @start AND b.status = 'cancelled')::int AS cancelled,
                       count(*) FILTER (WHERE b.created_at >= @start AND b.status = 'pending_payment')::int AS pending
                FROM public.bookings b JOIN owned_venues v ON v.id = b.venue_id
                WHERE b.created_at >= @previous AND b.created_at < @end
            ), payment_stats AS (
                SELECT COALESCE(sum(p.amount) FILTER (WHERE p.paid_at >= @start), 0) AS collected,
                       COALESCE(sum(p.amount) FILTER (WHERE p.paid_at < @start), 0) AS previous_collected,
                       count(*) FILTER (WHERE p.paid_at >= @start)::int AS payments
                FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
                JOIN owned_venues v ON v.id = b.venue_id
                WHERE p.status = 'success' AND p.paid_at >= @previous AND p.paid_at < @end
            ), slot_stats AS (
                SELECT count(*)::int AS total, count(*) FILTER (WHERE s.status = 'booked')::int AS booked
                FROM public.court_slots s JOIN public.courts c ON c.id = s.court_id
                JOIN owned_venues v ON v.id = c.venue_id
                WHERE s.start_at >= @start AND s.start_at < @end AND s.status <> 'blocked'
            )
            SELECT b.current_count AS Bookings, b.previous_count AS PreviousBookings,
                   b.cancelled AS CancelledBookings, b.pending AS PendingBookings,
                   p.collected AS CollectedAmount, p.previous_collected AS PreviousCollectedAmount,
                   p.payments AS SuccessfulPayments, s.total AS AvailableSlots, s.booked AS BookedSlots
            FROM booking_stats b CROSS JOIN payment_stats p CROSS JOIN slot_stats s;

            SELECT CASE WHEN extract(hour FROM s.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') < 6 THEN '00:00–06:00'
                        WHEN extract(hour FROM s.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') < 12 THEN '06:00–12:00'
                        WHEN extract(hour FROM s.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh') < 18 THEN '12:00–18:00'
                        ELSE '18:00–24:00' END AS Name,
                   count(*)::int AS Total, count(*) FILTER (WHERE s.status = 'booked')::int AS Booked
            FROM public.court_slots s JOIN public.courts c ON c.id = s.court_id
            JOIN public.venues v ON v.id = c.venue_id
            WHERE v.host_id = @hostId AND s.start_at >= @start AND s.start_at < @end AND s.status <> 'blocked'
            GROUP BY 1 ORDER BY 1;

            SELECT v.name AS Name, sum(p.amount) AS CollectedAmount, count(*)::int AS Payments
            FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
            JOIN public.venues v ON v.id = b.venue_id
            WHERE v.host_id = @hostId AND p.status = 'success' AND p.paid_at >= @start AND p.paid_at < @end
            GROUP BY v.id, v.name ORDER BY sum(p.amount) DESC, v.id LIMIT 3;
            """, new { hostId, start = start.UtcDateTime, end = end.UtcDateTime,
                previous = start.AddDays(-days).UtcDateTime }, transaction, cancellationToken: cancellationToken));
        var metrics = await rows.ReadSingleAsync<HostBusinessMetrics>();
        var bands = (await rows.ReadAsync<HostBusinessBand>()).ToArray();
        var venues = (await rows.ReadAsync<HostBusinessVenue>()).ToArray();
        await transaction.CommitAsync(cancellationToken);
        return new(metrics, bands, venues);
    }
}
