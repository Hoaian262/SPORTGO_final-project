using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "admin")]
[Route("api/admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminController(ManagementRepository management, AdminOperationsRepository operations) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard(CancellationToken cancellationToken) =>
        Ok(await management.DashboardAsync(null, cancellationToken));

    [HttpGet("revenue")]
    public async Task<IActionResult> Revenue(CancellationToken cancellationToken) =>
        Ok(await management.RevenueAsync(null, cancellationToken));

    [HttpGet("venues")]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        bool pendingOnly = true, [Range(1, 100000)] int page = 1) =>
        Ok(await management.ListVenuesAsync(null, pendingOnly, page, cancellationToken));

    [HttpPost("venues/{id:guid}/review")]
    public async Task<IActionResult> Review(Guid id, VenueReviewRequest request, CancellationToken cancellationToken)
    {
        if (request.Approve is false && string.IsNullOrWhiteSpace(request.Reason))
        {
            return Problem(statusCode: 400, title: "Provide a reason for rejecting the venue.");
        }

        var venue = await management.ReviewVenueAsync(id, request.Approve!.Value,
            request.Reason?.Trim(), cancellationToken);
        return venue is null ? NotFound() : Ok(venue);
    }

    public sealed record VenueReviewRequest([Required] bool? Approve, [StringLength(500)] string? Reason);

    [HttpGet("records/{resource}")]
    public async Task<IActionResult> Records(string resource, CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1)
    {
        var records = await operations.ListAsync(resource, page, cancellationToken);
        return records is null ? NotFound() : Ok(records.Value);
    }

    [HttpPut("reviews/{id:guid}/visibility")]
    public async Task<IActionResult> SetReviewVisibility(Guid id, VisibilityRequest request,
        CancellationToken cancellationToken) =>
        await operations.SetReviewVisibilityAsync(id, request.Visible!.Value, cancellationToken)
            ? NoContent() : NotFound();

    [HttpPut("users/{id:guid}/active")]
    public async Task<IActionResult> SetAccountActive(Guid id, AccountRequest request,
        CancellationToken cancellationToken) =>
        await operations.SetAccountActiveAsync(id, request.Active!.Value, cancellationToken)
            ? NoContent() : NotFound();

    public sealed record VisibilityRequest([Required] bool? Visible);
    public sealed record AccountRequest([Required] bool? Active);
}
