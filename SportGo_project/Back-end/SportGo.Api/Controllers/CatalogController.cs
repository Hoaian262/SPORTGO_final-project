using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Route("api/catalog")]
public sealed class CatalogController(CatalogRepository catalog) : ControllerBase
{
    [HttpGet("sports")]
    public async Task<IActionResult> Sports(CancellationToken cancellationToken) =>
        Ok(await catalog.GetSportsAsync(cancellationToken));

    [HttpGet("amenities")]
    public async Task<IActionResult> Amenities(CancellationToken cancellationToken) =>
        Ok(await catalog.GetAmenitiesAsync(cancellationToken));

    [HttpGet("venues")]
    public async Task<IActionResult> Venues(CancellationToken cancellationToken,
        [StringLength(120)] string? search, [Range(1, long.MaxValue)] long? sportId,
        [StringLength(120)] string? city, [StringLength(120)] string? district,
        [Range(0, 1e12)] decimal? minPrice,
        [Range(0, 1e12)] decimal? maxPrice, bool? indoor, [Range(1, long.MaxValue)] long? amenityId,
        [FromQuery] long[]? amenityIds, [FromQuery] string[]? ratingBands,
        [RegularExpression("name|price-asc|price-desc")] string sort = "name",
        [Range(1, 100000)] int page = 1, [Range(1, 100)] int pageSize = 20)
    {
        if (minPrice > maxPrice || amenityIds?.Any(id => id < 1) == true ||
            ratingBands?.Any(value => value is not ("5" or "4" or "3")) == true)
        {
            return Problem(statusCode: 400, title: "Invalid catalog filter.");
        }
        var requestedAmenities = amenityIds ?? (amenityId.HasValue ? new[] { amenityId.Value } : Array.Empty<long>());
        var (items, total) = await catalog.SearchAsync(
            new VenueSearch(search?.Trim(), sportId, city?.Trim(), GetDistrictTerms(district), minPrice, maxPrice,
                indoor, requestedAmenities, ratingBands?.Distinct().ToArray() ?? Array.Empty<string>(),
                sort, page, pageSize), cancellationToken);
        return Ok(new { items, total, page, pageSize });
    }

    private static string[] GetDistrictTerms(string? district)
    {
        var value = district?.Trim();
        if (string.IsNullOrWhiteSpace(value)) return Array.Empty<string>();
        return value.ToLowerInvariant() switch
        {
            "quận 5" => ["quận 5", "q. 5", "q.5", "q5"],
            "quận 8" => ["quận 8", "q. 8", "q.8", "q8"],
            "quận 10" => ["quận 10", "q. 10", "q.10", "q10"],
            "thủ đức" => ["thủ đức", "tp. thủ đức", "thành phố thủ đức"],
            _ => [value]
        };
    }

    [HttpGet("venues/{id:guid}")]
    public async Task<IActionResult> Venue(Guid id, CancellationToken cancellationToken)
    {
        var venue = await catalog.FindVenueAsync(id, cancellationToken);
        return venue is null ? NotFound() : Ok(venue.Value);
    }

    [HttpGet("courts/{id:guid}/slots")]
    public async Task<IActionResult> Slots(Guid id, [FromQuery, Required] DateOnly? date,
        CancellationToken cancellationToken) =>
        Ok(await catalog.GetSlotsAsync(id, date!.Value, cancellationToken));
}
