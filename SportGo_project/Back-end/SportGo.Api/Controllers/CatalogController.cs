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

    [HttpGet("venues")]
    public async Task<IActionResult> Venues(CancellationToken cancellationToken,
        [StringLength(120)] string? search, [Range(1, long.MaxValue)] long? sportId,
        [StringLength(120)] string? district, [Range(0, 1e12)] decimal? minPrice,
        [Range(0, 1e12)] decimal? maxPrice, bool? indoor, [Range(1, long.MaxValue)] long? amenityId,
        [RegularExpression("name|price-asc|price-desc")] string sort = "name",
        [Range(1, 100000)] int page = 1, [Range(1, 100)] int pageSize = 20)
    {
        if (minPrice > maxPrice)
        {
            return Problem(statusCode: 400, title: "Minimum price exceeds maximum price.");
        }
        var (items, total) = await catalog.SearchAsync(
            new VenueSearch(search?.Trim(), sportId, district?.Trim(), minPrice, maxPrice,
                indoor, amenityId, sort, page, pageSize), cancellationToken);
        return Ok(new { items, total, page, pageSize });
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
