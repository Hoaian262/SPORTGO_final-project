using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed class AdminOperationsRepository(DbConnectionFactory database)
{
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
}
