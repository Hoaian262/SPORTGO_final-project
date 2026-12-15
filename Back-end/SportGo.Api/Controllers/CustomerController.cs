using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;
using SportGo.Api.Data;
using Dapper;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "customer")]
[Route("api/customer")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class CustomerController(CustomerRepository customer) : ControllerBase
{
    // Each confirmed profile has at most one entitlement for this existing campaign.
    // Checkout owns reservations and redemption. Reading this offer never consumes a use.
    [HttpGet("welcome-offer")]
    public async Task<IActionResult> WelcomeOffer([FromServices] DbConnectionFactory db, CancellationToken token)
    {
        await using var connection = await db.CreateConnectionAsync(token);
        var offer = await connection.QuerySingleOrDefaultAsync<WelcomeOfferDto>(new CommandDefinition("""
            select v.code, v.discount_type as DiscountType, v.discount_value as DiscountValue,
                   v.min_order_amount as Minimum,
                   v.max_discount as Maximum, v.expires_at as ExpiresAt
            from public.vouchers v
            join public.profiles p on p.id = @Id and p.is_active and p.role = 'customer'
            join auth.users u on u.id = p.id and u.email_confirmed_at is not null and u.deleted_at is null
            where v.is_active and v.venue_id is null
              and v.starts_at <= now() and now() < v.expires_at
              and not exists (select 1 from public.voucher_usages x where x.voucher_id=v.id
                and x.customer_id=p.id and x.status in ('reserved','redeemed'))
              and (v.usage_limit is null or v.usage_limit > (select count(*) from public.voucher_usages x
                where x.voucher_id=v.id and x.status in ('reserved','redeemed')))
            order by v.created_at desc, v.id desc
            limit 1
            """, new { Id = CustomerId }, cancellationToken: token));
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

    [HttpGet("vouchers/available")]
    public async Task<IActionResult> AvailableVouchers([FromServices] DbConnectionFactory db, CancellationToken token)
    {
        await using var connection = await db.CreateConnectionAsync(token);
        var vouchers = await connection.QueryAsync<AvailableVoucherDto>(new CommandDefinition("""
            SELECT v.code AS Code, v.name AS Name,
                   v.discount_type::text AS DiscountType, v.discount_value AS DiscountValue,
                   v.min_order_amount AS Minimum, v.max_discount AS Maximum,
                   v.starts_at AS StartsAt, v.expires_at AS ExpiresAt,
                   CASE
                       WHEN now() < v.starts_at THEN 'not_started'
                       WHEN now() >= v.expires_at THEN 'expired'
                       WHEN v.usage_limit IS NOT NULL AND v.usage_limit <= (
                           SELECT count(*) FROM public.voucher_usages x
                           WHERE x.voucher_id = v.id AND x.status IN ('reserved', 'redeemed')
                       ) THEN 'usage_limit'
                       WHEN v.per_user_limit <= (
                           SELECT count(*) FROM public.voucher_usages x
                           WHERE x.voucher_id = v.id AND x.customer_id = p.id
                             AND x.status IN ('reserved', 'redeemed')
                       ) THEN 'user_limit'
                       ELSE NULL
                   END AS UnavailableReason
            FROM public.vouchers v
            JOIN public.profiles p ON p.id = @Id AND p.is_active AND p.role = 'customer'
            JOIN auth.users u ON u.id = p.id
                AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
            WHERE v.is_active
              AND v.venue_id IS NULL
            ORDER BY v.created_at DESC, v.id DESC
            """, new { Id = CustomerId }, cancellationToken: token));
        return Ok(vouchers);
    }

    public sealed class AvailableVoucherDto
    {
        public string Code { get; set; } = "";
        public string Name { get; set; } = "";
        public string DiscountType { get; set; } = "percentage";
        public decimal DiscountValue { get; set; }
        public decimal Minimum { get; set; }
        public decimal? Maximum { get; set; }
        public DateTime StartsAt { get; set; }
        public DateTime ExpiresAt { get; set; }
        public string? UnavailableReason { get; set; }
    }

    [HttpGet("wishlist")]
    public async Task<IActionResult> Wishlist(CancellationToken cancellationToken) =>
        Ok(await customer.WishlistAsync(CustomerId, cancellationToken));

    [HttpPut("wishlist/{venueId:guid}")]
    public async Task<IActionResult> SaveVenue(Guid venueId, CancellationToken cancellationToken) =>
        await customer.SaveVenueAsync(CustomerId, venueId, cancellationToken) ? NoContent() : NotFound();

    [HttpDelete("wishlist/{venueId:guid}")]
    public async Task<IActionResult> RemoveVenue(Guid venueId, CancellationToken cancellationToken)
    {
        await customer.RemoveVenueAsync(CustomerId, venueId, cancellationToken);
        return NoContent();
    }

    [HttpPost("reviews/{bookingId:guid}")]
    public async Task<IActionResult> Review(Guid bookingId, BookingReviewRequest request,
        CancellationToken cancellationToken)
    {
        var reviewId = await customer.CreateReviewAsync(CustomerId, bookingId, request.Rating,
            request.Comment?.Trim(), cancellationToken);
        return reviewId is null
            ? Problem(statusCode: 409, title: "A successfully paid booking with all court times elapsed and no existing review is required.")
            : StatusCode(201, new { id = reviewId });
    }

    private Guid CustomerId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    public sealed record BookingReviewRequest([Range(1, 5)] int Rating, [StringLength(2000)] string? Comment);
}
