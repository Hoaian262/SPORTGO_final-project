using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed class AdminOperationsRepository(DbConnectionFactory database)
{
    public async Task<JsonElement> AttentionAsync(CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            WITH attention AS (
                SELECT 'cancelled_booking' AS kind, b.id, b.booking_code AS code,
                       b.contact_name AS customer, b.cancellation_reason AS description,
                       b.created_at AS occurred_at
                FROM public.bookings b
                WHERE b.status::text = 'cancelled'
                UNION ALL
                SELECT 'refund_request' AS kind, r.id, b.booking_code AS code,
                       b.contact_name AS customer, r.reason AS description,
                       r.created_at AS occurred_at
                FROM public.refunds r
                JOIN public.bookings b ON b.id = r.booking_id
                WHERE lower(r.status::text) NOT IN
                    ('completed', 'rejected', 'cancelled', 'refunded', 'failed', 'success')
            )
            SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.occurred_at DESC), '[]'::jsonb)::text
            FROM (SELECT * FROM attention ORDER BY occurred_at DESC LIMIT 50) q
            """, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    public async Task<JsonElement?> FindBookingAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT jsonb_build_object(
                'id', b.id, 'bookingCode', b.booking_code, 'status', b.status::text,
                'venueName', v.name, 'customerName', b.contact_name,
                'customerPhone', b.contact_phone, 'customerEmail', b.contact_email,
                'customerNote', b.customer_note, 'createdAt', b.created_at,
                'expiresAt', b.expires_at, 'courtSubtotal', b.court_subtotal,
                'serviceSubtotal', b.service_subtotal, 'discountAmount', b.discount_amount,
                'totalAmount', b.total_amount, 'cancellationReason', b.cancellation_reason,
                'slots', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'courtName', i.court_name, 'startAt', i.start_at,
                        'endAt', i.end_at, 'unitPrice', i.unit_price) ORDER BY i.start_at, i.id)
                    FROM public.booking_items i WHERE i.booking_id = b.id), '[]'::jsonb),
                'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'name', s.service_name, 'quantity', s.quantity,
                        'unitPrice', s.unit_price, 'subtotal', s.subtotal) ORDER BY s.service_name, s.id)
                    FROM public.booking_services s WHERE s.booking_id = b.id), '[]'::jsonb),
                'payments', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'reference', p.transaction_ref, 'provider', p.provider,
                        'amount', p.amount, 'status', p.status::text, 'createdAt', p.created_at)
                    ORDER BY p.created_at DESC, p.id DESC)
                    FROM public.payments p WHERE p.booking_id = b.id), '[]'::jsonb)
            )::text
            FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
            WHERE b.id = @id
            """, new { id }, cancellationToken: cancellationToken));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }

    public async Task<JsonElement?> ListAsync(string resource, int page, CancellationToken cancellationToken)
    {
        var query = resource switch
        {
            "users" => """
                SELECT id, full_name AS name, role::text, is_active AS active
                FROM public.profiles ORDER BY created_at DESC, id
                """,
            "courts" => """
                SELECT c.id, c.name, v.name AS venue, s.name AS sport, c.is_active AS active
                FROM public.courts c JOIN public.venues v ON v.id = c.venue_id
                JOIN public.sports s ON s.id = c.sport_id ORDER BY v.name, c.name, c.id
                """,
            "sports" => """
                SELECT id, name, slug, is_active AS active FROM public.sports ORDER BY name, id
                """,
            "bookings" => """
                SELECT b.id, booking_code AS code, v.name AS venue, b.status::text, total_amount AS amount
                FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
                ORDER BY b.created_at DESC, b.id
                """,
            "payments" => """
                SELECT id, transaction_ref AS reference, booking_id AS booking, provider, amount, status::text
                FROM public.payments ORDER BY created_at DESC, id
                """,
            "reconciliation" => """
                SELECT id, transaction_ref AS reference, booking_id AS booking, amount, status::text
                FROM public.payments WHERE status = 'requires_review' ORDER BY created_at DESC, id
                """,
            "vouchers" => """
                SELECT id, code, name, discount_type::text AS "discountType", discount_value AS "discountValue",
                       expires_at AS "expiresAt", is_active AS active
                FROM public.vouchers ORDER BY created_at DESC, id
                """,
            "reviews" => """
                SELECT r.id, v.name AS venue, r.rating, r.comment, r.is_visible AS visible
                FROM public.reviews r JOIN public.venues v ON v.id = r.venue_id
                ORDER BY r.created_at DESC, r.id
                """,
            "refunds" => """
                SELECT id, booking_id AS booking, amount, reason, status::text
                FROM public.refunds ORDER BY created_at DESC, id
                """,
            _ => null
        };
        if (query is null)
        {
            return null;
        }

        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition($"""
            SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb)::text
            FROM ({query} LIMIT 30 OFFSET ((@page - 1) * 30)) q
            """, new { page }, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    public async Task<bool> SetReviewVisibilityAsync(Guid id, bool visible, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.reviews SET is_visible = @visible WHERE id = @id
            """, new { id, visible }, cancellationToken: cancellationToken)) == 1;
    }

    public async Task<bool> SetAccountActiveAsync(Guid id, bool active, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.profiles SET is_active = @active
            WHERE id = @id AND role IN ('customer', 'host')
            """, new { id, active }, cancellationToken: cancellationToken)) == 1;
    }

    public async Task CreateAccountProfileAsync(Guid id, string fullName, string role,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var roleLiteral = role switch
        {
            "customer" => "'customer'",
            "host" => "'host'",
            _ => throw new ArgumentOutOfRangeException(nameof(role))
        };
        await connection.ExecuteAsync(new CommandDefinition($"""
            INSERT INTO public.profiles (id, full_name, role, is_active)
            VALUES (@id, @fullName, {roleLiteral}, TRUE)
            ON CONFLICT (id) DO UPDATE
            SET full_name = EXCLUDED.full_name, role = EXCLUDED.role, is_active = TRUE
            """, new { id, fullName }, cancellationToken: cancellationToken));
    }

    public async Task<bool> IsDeletableAccountAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS (
                SELECT 1 FROM public.profiles
                WHERE id = @id AND role IN ('customer', 'host')
            )
            """, new { id }, cancellationToken: cancellationToken));
    }
}
