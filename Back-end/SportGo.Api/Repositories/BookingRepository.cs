using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record BookingSummary(Guid Id, string BookingCode, Guid VenueId, string VenueName,
    string? CoverImage, string Status, decimal TotalAmount, DateTime CreatedAt, DateTime? ExpiresAt);

public sealed class BookingRepository(DbConnectionFactory database)
{
    public Task<JsonElement?> CreateAsync(Guid customerId, Guid venueId, Guid[] slots, string name,
        string phone, string? email, string? note, CancellationToken cancellationToken) =>
        QueryJsonAsync("""
            SELECT public.create_booking(@customerId, @venueId, @slots, @name, @phone, @email, @note)::text
            """, new { customerId, venueId, slots, name, phone, email, note }, cancellationToken);

    public Task<JsonElement?> CheckoutAsync(Guid customerId, Guid id, string services, string? voucher,
        CancellationToken cancellationToken) =>
        QueryJsonAsync("""
            SELECT public.update_booking_checkout(@customerId, @id, CAST(@services AS jsonb), @voucher)::text
            """, new { customerId, id, services, voucher }, cancellationToken);

    public Task<JsonElement?> RequestCancellationAsync(Guid customerId, Guid id, string reason,
        CancellationToken cancellationToken) =>
        QueryJsonAsync("""
            SELECT public.request_booking_cancellation(@customerId, @id, @reason)::text
            """, new { customerId, id, reason }, cancellationToken);

    public Task<JsonElement?> AbandonPendingAsync(Guid customerId, Guid id,
        CancellationToken cancellationToken) =>
        QueryJsonAsync("""
            SELECT public.abandon_pending_booking(@customerId, @id)::text
            """, new { customerId, id }, cancellationToken);

    public async Task<IEnumerable<BookingSummary>> ListAsync(Guid customerId, int page, int pageSize,
        CancellationToken cancellationToken)
    {
        await CompleteElapsedBookingsAsync(customerId, cancellationToken);
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<BookingSummary>(new CommandDefinition("""
            SELECT b.id, b.booking_code AS BookingCode, b.venue_id AS VenueId, v.name AS VenueName,
                   v.cover_image AS CoverImage,
                   b.status::text AS Status, b.total_amount AS TotalAmount,
                   b.created_at AS CreatedAt, b.expires_at AS ExpiresAt
            FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
            WHERE b.customer_id = @customerId
            ORDER BY b.created_at DESC, b.id DESC
            LIMIT @pageSize OFFSET ((@page - 1) * @pageSize)
            """, new { customerId, page, pageSize }, cancellationToken: cancellationToken));
    }

    public async Task<JsonElement?> FindAsync(Guid customerId, Guid id, CancellationToken cancellationToken)
    {
        await CompleteElapsedBookingsAsync(customerId, cancellationToken);
        // PostgreSQL resolves table names before evaluating CASE, even for pending orders.
        const string latestRequest = """
            (SELECT jsonb_build_object(
                'id', cr.id, 'status', cr.status, 'reason', cr.reason,
                'rejectionReason', cr.rejection_reason, 'createdAt', cr.created_at)
             FROM public.cancellation_requests cr
             WHERE cr.booking_id = b.id AND cr.customer_id = b.customer_id
             ORDER BY cr.created_at DESC LIMIT 1)
            """;
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var hasRequests = await connection.ExecuteScalarAsync<bool>(new CommandDefinition(
            "SELECT to_regclass('public.cancellation_requests') IS NOT NULL",
            cancellationToken: cancellationToken));
        var sql = $"""
            SELECT jsonb_build_object(
                'id', b.id, 'bookingCode', b.booking_code, 'status', b.status,
                'venueId', b.venue_id, 'venueName', v.name, 'coverImage', v.cover_image,
                'contactName', b.contact_name, 'contactPhone', b.contact_phone,
                'contactEmail', b.contact_email, 'createdAt', b.created_at,
                'expiresAt', b.expires_at, 'courtSubtotal', b.court_subtotal,
                'serviceSubtotal', b.service_subtotal, 'discountAmount', b.discount_amount,
                'totalAmount', b.total_amount, 'cancellationReason', b.cancellation_reason,
                'slots', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'id', i.slot_id, 'courtName', i.court_name, 'startAt', i.start_at,
                        'endAt', i.end_at, 'unitPrice', i.unit_price) ORDER BY i.start_at, i.id)
                    FROM public.booking_items i WHERE i.booking_id = b.id), '[]'::jsonb),
                'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'id', s.service_id, 'name', s.service_name, 'quantity', s.quantity,
                        'unitPrice', s.unit_price, 'subtotal', s.subtotal) ORDER BY s.service_name, s.id)
                    FROM public.booking_services s WHERE s.booking_id = b.id), '[]'::jsonb),
                'paymentStatus', (SELECT p.status FROM public.payments p WHERE p.booking_id = b.id
                    ORDER BY p.created_at DESC, p.id DESC LIMIT 1),
                'voucherCode', (SELECT v.code FROM public.voucher_usages vu
                    JOIN public.vouchers v ON v.id = vu.voucher_id
                    WHERE vu.booking_id = b.id AND vu.status IN ('reserved', 'redeemed') LIMIT 1),
                'review', (SELECT jsonb_build_object('rating', r.rating, 'comment', r.comment,
                        'createdAt', r.created_at)
                    FROM public.reviews r WHERE r.booking_id = b.id),
                'refundStatus', (SELECT r.status FROM public.refunds r WHERE r.booking_id = b.id
                    ORDER BY r.created_at DESC, r.id DESC LIMIT 1),
                'refundAmount', (SELECT r.amount FROM public.refunds r WHERE r.booking_id = b.id
                    ORDER BY r.created_at DESC, r.id DESC LIMIT 1),
                'refundReason', (SELECT r.reason FROM public.refunds r WHERE r.booking_id = b.id
                    ORDER BY r.created_at DESC, r.id DESC LIMIT 1),
                'cancellationRequest', {(hasRequests ? latestRequest : "NULL::jsonb")}
            )::text
            FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
            WHERE b.id = @id AND b.customer_id = @customerId
            """;
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition(
            sql, new { customerId, id }, cancellationToken: cancellationToken));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }

    private async Task CompleteElapsedBookingsAsync(Guid customerId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.bookings b
            SET status = 'completed'
            WHERE b.customer_id = @customerId
              AND b.status = 'confirmed'
              AND EXISTS (SELECT 1 FROM public.booking_items i WHERE i.booking_id = b.id)
              AND NOT EXISTS (
                  SELECT 1 FROM public.booking_items i
                  WHERE i.booking_id = b.id AND i.end_at > now()
              )
            """, new { customerId }, cancellationToken: cancellationToken));
    }

    private async Task<JsonElement?> QueryJsonAsync(string sql, object parameters,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(
            new CommandDefinition(sql, parameters, cancellationToken: cancellationToken));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }
}
