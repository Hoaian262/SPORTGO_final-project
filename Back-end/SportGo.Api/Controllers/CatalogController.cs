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
        [Range(1, 100000)] int page = 1, [Range(1, 100)] int pageSize = 20,
        [FromQuery] DateOnly? date = null)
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
                sort, page, pageSize, date?.ToDateTime(TimeOnly.MinValue)), cancellationToken);
        return Ok(new { items, total, page, pageSize });
    }

    private static string[] GetDistrictTerms(string? district)
    {
        var value = district?.Trim();
        if (string.IsNullOrWhiteSpace(value)) return Array.Empty<string>();
        return value.ToLowerInvariant() switch
        {
            "quận 1" => ["quận 1", "q. 1", "q.1", "q1"],
            "quận 2" => ["quận 2", "q. 2", "q.2", "q2"],
            "quận 3" => ["quận 3", "q. 3", "q.3", "q3"],
            "quận 4" => ["quận 4", "q. 4", "q.4", "q4"],
            // Chợ Quán is the current ward name for venues historically indexed under District 5.
            "quận 5" => ["quận 5", "q. 5", "q.5", "q5", "chợ quán"],
            "quận 6" => ["quận 6", "q. 6", "q.6", "q6"],
            "quận 7" => ["quận 7", "q. 7", "q.7", "q7"],
            "quận 8" => ["quận 8", "q. 8", "q.8", "q8"],
            "quận 9" => ["quận 9", "q. 9", "q.9", "q9"],
            "quận 10" => ["quận 10", "q. 10", "q.10", "q10"],
            "quận 11" => ["quận 11", "q. 11", "q.11", "q11"],
            "quận 12" => ["quận 12", "q. 12", "q.12", "q12"],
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
    [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
    public async Task<IActionResult> Slots(Guid id, [FromQuery, Required] DateOnly? date,
        [FromQuery] bool includeUnavailable, CancellationToken cancellationToken) =>
        Ok(await catalog.GetSlotsAsync(id, date!.Value, includeUnavailable, cancellationToken));
}
