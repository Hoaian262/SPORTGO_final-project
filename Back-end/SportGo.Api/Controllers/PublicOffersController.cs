using Dapper;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Data;

namespace SportGo.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/offers")]
public sealed class PublicOffersController(DbConnectionFactory db) : ControllerBase
{
    [HttpGet("welcome")]
    public async Task<IActionResult> Welcome(CancellationToken cancellationToken)
    {
        await using var connection = await db.CreateConnectionAsync(cancellationToken);
        var offer = await connection.QuerySingleOrDefaultAsync<WelcomeOfferDto>(new CommandDefinition("""
            SELECT code, discount_type AS DiscountType, discount_value AS DiscountValue,
                   min_order_amount AS Minimum,
                   max_discount AS Maximum, expires_at AS ExpiresAt
            FROM public.vouchers v
            WHERE v.is_active AND v.venue_id IS NULL
              AND v.starts_at <= now() AND now() < v.expires_at
              AND (v.usage_limit IS NULL OR v.usage_limit > (
                  SELECT count(*) FROM public.voucher_usages x
                  WHERE x.voucher_id = v.id AND x.status IN ('reserved', 'redeemed')
              ))
            ORDER BY v.created_at DESC, v.id DESC
            LIMIT 1
            """, cancellationToken: cancellationToken));

        return offer is null ? NoContent() : Ok(offer);
    }

    public sealed class WelcomeOfferDto
    {
        public string Code { get; set; } = "";
        public string DiscountType { get; set; } = "percentage";
        public decimal DiscountValue { get; set; }
        public decimal? Minimum { get; set; }
        public decimal? Maximum { get; set; }
        public DateTime ExpiresAt { get; set; }
    }
}
