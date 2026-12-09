using System.ComponentModel.DataAnnotations;

namespace SportGo.Api.DTOs;

public sealed record VoucherRequest(
    Guid? VenueId,
    [Required, StringLength(40), RegularExpression("[a-zA-Z0-9_-]+")] string Code,
    [Required, StringLength(120)] string Name,
    [Required, RegularExpression("percentage|fixed_amount")] string DiscountType,
    [Range(1, 1e12)] decimal DiscountValue,
    [Required] DateTimeOffset? StartsAt, [Required] DateTimeOffset? ExpiresAt,
    [Range(0, 1e12)] decimal MinOrderAmount = 0,
    [Range(1, 1e12)] decimal? MaxDiscount = null,
    [Range(1, int.MaxValue)] int? UsageLimit = null,
    [Range(1, int.MaxValue)] int PerUserLimit = 1);
