using Dapper;
using SportGo.Api.Data;
using SportGo.Api.DTOs;

namespace SportGo.Api.Repositories;

public sealed record ManagedVoucher(Guid Id, string Code, string Name, Guid? VenueId, string? Venue,
    string DiscountType, decimal DiscountValue, DateTime StartsAt, DateTime ExpiresAt, bool Active,
    decimal MinOrderAmount, decimal? MaxDiscount, int? UsageLimit, int PerUserLimit, int UsedCount);

public sealed class VoucherRepository(DbConnectionFactory database)
{
    public async Task<IEnumerable<ManagedVoucher>> ListAsync(Guid? hostId, int page,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<ManagedVoucher>(new CommandDefinition("""
            SELECT x.id, x.code, x.name, x.venue_id AS VenueId, v.name AS Venue,
                   x.discount_type::text AS DiscountType, x.discount_value AS DiscountValue,
                   x.starts_at AS StartsAt, x.expires_at AS ExpiresAt, x.is_active AS Active,
                   x.min_order_amount AS MinOrderAmount, x.max_discount AS MaxDiscount,
                   x.usage_limit AS UsageLimit, x.per_user_limit AS PerUserLimit,
                   (SELECT count(*)::int FROM public.voucher_usages u
                    WHERE u.voucher_id = x.id AND u.status IN ('reserved', 'redeemed')) AS UsedCount
            FROM public.vouchers x LEFT JOIN public.venues v ON v.id = x.venue_id
            WHERE @hostId::uuid IS NULL OR v.host_id = @hostId
            ORDER BY x.created_at DESC, x.id LIMIT 30 OFFSET ((@page - 1) * 30)
            """, new { hostId, page }, cancellationToken: cancellationToken));
    }

    public async Task<Guid?> CreateAsync(Guid actor, bool hostOnly, VoucherRequest request,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<Guid?>(new CommandDefinition("""
            INSERT INTO public.vouchers (code, name, venue_id, created_by, discount_type, discount_value,
                starts_at, expires_at, min_order_amount, max_discount, usage_limit, per_user_limit, is_active)
            SELECT @Code, @Name, @VenueId, @actor, CAST(@DiscountType AS public.discount_type),
                @DiscountValue, @StartsAt, @ExpiresAt, @MinOrderAmount, @MaxDiscount, @UsageLimit,
                @PerUserLimit, true
            WHERE (@VenueId::uuid IS NULL AND NOT @hostOnly) OR EXISTS (
                SELECT 1 FROM public.venues v WHERE v.id = @VenueId
                AND (NOT @hostOnly OR v.host_id = @actor))
            RETURNING id
            """, new
        {
            actor, hostOnly, request.VenueId, Code = request.Code.ToUpperInvariant(), Name = request.Name.Trim(),
            request.DiscountType, request.DiscountValue, StartsAt = request.StartsAt!.Value.UtcDateTime,
            ExpiresAt = request.ExpiresAt!.Value.UtcDateTime, request.MinOrderAmount, request.MaxDiscount,
            request.UsageLimit, request.PerUserLimit
        }, cancellationToken: cancellationToken));
    }

    public async Task<bool> SetActiveAsync(Guid? hostId, Guid id, bool active, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.vouchers x SET is_active = @active
            WHERE x.id = @id AND (@hostId::uuid IS NULL OR EXISTS (
                SELECT 1 FROM public.venues v WHERE v.id = x.venue_id AND v.host_id = @hostId))
            """, new { hostId, id, active }, cancellationToken: cancellationToken)) == 1;
    }
}
