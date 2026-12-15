using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "host")]
[Route("api/host")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class HostController(ManagementRepository management) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard(CancellationToken cancellationToken) =>
        Ok(await management.DashboardAsync(HostId, cancellationToken));

    [HttpGet("revenue")]
    public async Task<IActionResult> Revenue(CancellationToken cancellationToken) =>
        Ok(await management.RevenueAsync(HostId, cancellationToken));

    [HttpGet("venues")]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1) =>
        Ok(await management.ListVenuesAsync(HostId, pendingOnly: false, page, cancellationToken));

    [HttpPost("venues")]
    public async Task<IActionResult> Create(VenueRequest request, CancellationToken cancellationToken)
    {
        var venue = await management.CreateVenueAsync(HostId, request.Name.Trim(),
            request.Slug, request.Address.Trim(), request.District?.Trim(), cancellationToken);
        return venue is null ? Conflict() : StatusCode(201, venue);
    }

    [HttpPost("venues/{id:guid}/submit")]
    public async Task<IActionResult> Submit(Guid id, CancellationToken cancellationToken)
    {
        var venue = await management.SubmitVenueAsync(id, HostId, cancellationToken);
        return venue is null ? NotFound() : Ok(venue);
    }

    [HttpPut("venues/{id:guid}")]
    public async Task<IActionResult> Update(Guid id, VenueUpdate request, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(request.CoverImage) &&
            (!Uri.TryCreate(request.CoverImage.Trim(), UriKind.Absolute, out var image) ||
             image.Scheme != Uri.UriSchemeHttps))
        {
            return Problem(statusCode: 400, title: "Cover image must use HTTPS.");
        }

        var venue = await management.UpdateVenueAsync(id, HostId, request.Name.Trim(),
            request.Address.Trim(), request.District?.Trim(), request.Description?.Trim(),
            request.CoverImage?.Trim(), cancellationToken);
        return venue is null ? NotFound() : Ok(venue);
    }

    [HttpPut("venues/{id:guid}/status")]
    public async Task<IActionResult> SetVenueStatus(Guid id, VenueStatusRequest request,
        CancellationToken cancellationToken)
    {
        var venue = await management.SetVenueAvailabilityAsync(id, HostId, request.Active!.Value,
            cancellationToken);
        return venue is null
            ? Conflict("Only an owned approved or suspended venue can change availability.")
            : Ok(venue);
    }

    [HttpDelete("venues/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var deleted = await management.DeleteVenueAsync(id, HostId, cancellationToken);
        return deleted ? NoContent() : Conflict("Only an owned draft/rejected venue without courts can be deleted.");
    }

    private Guid HostId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    public sealed record VenueRequest([Required, StringLength(120)] string Name,
        [Required, StringLength(120), RegularExpression("[a-z0-9]+(?:-[a-z0-9]+)*")] string Slug,
        [Required, StringLength(300)] string Address, [StringLength(120)] string? District);
    public sealed record VenueUpdate([Required, StringLength(120)] string Name,
        [Required, StringLength(300)] string Address, [StringLength(120)] string? District,
        [StringLength(2000)] string? Description, [StringLength(500)] string? CoverImage);
    public sealed record VenueStatusRequest([Required] bool? Active);
}
