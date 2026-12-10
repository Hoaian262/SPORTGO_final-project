using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;
using SportGo.Api.Services;
using System.Net;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "admin")]
[Route("api/admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminController(ManagementRepository management, AdminOperationsRepository operations,
    SupabaseAdminUsersService authUsers) : ControllerBase
{
    [HttpGet("dashboard")]
    public async Task<IActionResult> Dashboard(CancellationToken cancellationToken) =>
        Ok(await management.DashboardAsync(null, cancellationToken));

    [HttpGet("revenue")]
    public async Task<IActionResult> Revenue(CancellationToken cancellationToken) =>
        Ok(await management.RevenueAsync(null, cancellationToken));

    [HttpGet("attention")]
    public async Task<IActionResult> Attention(CancellationToken cancellationToken) =>
        Ok(await operations.AttentionAsync(cancellationToken));

    [HttpGet("venues")]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        bool pendingOnly = true, [Range(1, 100000)] int page = 1,
        [RegularExpression("^(pending|approved|rejected|draft)$")] string? status = null,
        [StringLength(120)] string? district = null,
        [StringLength(120)] string? search = null,
        [RegularExpression("^(review-first|newest|oldest|name|courts)$")] string sortBy = "newest") =>
        Ok(await management.ListVenuesAsync(null, pendingOnly, page, cancellationToken,
            status, district?.Trim(), search?.Trim(), sortBy));

    [HttpGet("venues/{id:guid}/courts")]
    public async Task<IActionResult> VenueCourts(Guid id, CancellationToken cancellationToken) =>
        Ok(await management.ListVenueCourtsAsync(id, cancellationToken));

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

    [HttpGet("bookings/{id:guid}")]
    public async Task<IActionResult> BookingDetails(Guid id, CancellationToken cancellationToken)
    {
        var booking = await operations.FindBookingAsync(id, cancellationToken);
        return booking is null ? NotFound() : Ok(booking.Value);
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

    /// <summary>Creates a customer or host account for the SportGo platform.</summary>
    public sealed record CreateAccountRequest(
        [Required, EmailAddress, StringLength(254)] string Email,
        [Required, StringLength(256, MinimumLength = 8)] string Password,
        [Required, StringLength(120)] string FullName,
        [Required, RegularExpression("^(customer|host)$")] string Role);

    /// <summary>Identifies the account created for the platform.</summary>
    public sealed record AccountResponse(Guid Id, string FullName, string Role, bool Active);

    [HttpPost("users")]
    [ProducesResponseType<AccountResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> CreateAccount(CreateAccountRequest request,
        CancellationToken cancellationToken)
    {
        if (!authUsers.IsConfigured)
        {
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "Account administration is not configured.");
        }

        var (status, id) = await authUsers.CreateAsync(request.Email.Trim().ToLowerInvariant(),
            request.Password, request.FullName.Trim(), cancellationToken);
        if (status == HttpStatusCode.Conflict || status == HttpStatusCode.UnprocessableEntity ||
            status == HttpStatusCode.BadRequest)
        {
            return Conflict(new ProblemDetails { Status = StatusCodes.Status409Conflict,
                Title = "An account with this email may already exist." });
        }
        if (id is null)
        {
            return Problem(statusCode: StatusCodes.Status502BadGateway,
                title: "The account provider returned an invalid response.");
        }

        try
        {
            await operations.CreateAccountProfileAsync(id.Value, request.FullName.Trim(),
                request.Role, cancellationToken);
        }
        catch
        {
            await authUsers.DeleteAsync(id.Value, CancellationToken.None);
            throw;
        }

        var account = new AccountResponse(id.Value, request.FullName.Trim(), request.Role, true);
        return Created("/api/admin/records/users", account);
    }

    [HttpDelete("users/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> DeleteAccount(Guid id, CancellationToken cancellationToken)
    {
        if (!authUsers.IsConfigured)
        {
            return Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                title: "Account administration is not configured.");
        }
        if (!await operations.IsDeletableAccountAsync(id, cancellationToken)) return NotFound();

        var status = await authUsers.DeleteAsync(id, cancellationToken);
        return status switch
        {
            HttpStatusCode.OK or HttpStatusCode.NoContent => NoContent(),
            HttpStatusCode.NotFound => NotFound(),
            _ => Conflict(new ProblemDetails { Status = StatusCodes.Status409Conflict,
                Title = "The account could not be deleted while it is linked to platform data." })
        };
    }
}
