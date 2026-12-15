using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "host")]
[Route("api/host")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class HostOperationsController(HostOperationsRepository operations) : ControllerBase
{
    [HttpGet("venues/{venueId:guid}/courts")]
    public async Task<IActionResult> Courts(Guid venueId, CancellationToken cancellationToken,
        Guid? courtId = null, [Range(0, 6)] short? dayOfWeek = null) =>
        Ok(await operations.ListCourtsAsync(HostId, venueId, courtId, dayOfWeek, cancellationToken));

    [HttpPost("venues/{venueId:guid}/courts")]
    public Task<IActionResult> CreateCourt(Guid venueId, CourtRequest request, CancellationToken cancellationToken) =>
        SaveCourt(venueId, null, request, cancellationToken);

    [HttpPut("venues/{venueId:guid}/courts/{courtId:guid}")]
    public Task<IActionResult> UpdateCourt(Guid venueId, Guid courtId, CourtRequest request,
        CancellationToken cancellationToken) => SaveCourt(venueId, courtId, request, cancellationToken);

    [HttpGet("courts/{courtId:guid}/schedules")]
    public async Task<IActionResult> Schedules(Guid courtId, CancellationToken cancellationToken) =>
        Ok(await operations.SchedulesAsync(HostId, courtId, cancellationToken));

    [HttpPut("courts/{courtId:guid}/schedules/{day:int}")]
    public Task<IActionResult> SaveSchedule(Guid courtId, [Range(0, 6)] short day, ScheduleRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Closes <= request.Opens || request.SlotDuration is not (30 or 60 or 90 or 120))
        {
            return Task.FromResult<IActionResult>(Problem(statusCode: 400, title: "Invalid opening hours or slot duration."));
        }
        return SaveAsync(() => operations.SaveScheduleAsync(HostId, courtId, day, request.Opens,
            request.Closes, request.SlotDuration, request.Active, cancellationToken));
    }

    [HttpGet("courts/{courtId:guid}/slots")]
    public async Task<IActionResult> Slots(Guid courtId, [FromQuery, Required] DateOnly? date,
        CancellationToken cancellationToken) =>
        Ok(await operations.SlotsAsync(HostId, courtId, date!.Value, cancellationToken));

    [HttpPost("courts/{courtId:guid}/slots")]
    public Task<IActionResult> CreateSlot(Guid courtId, SlotRequest request, CancellationToken cancellationToken)
    {
        if (request.Ends <= request.Starts || request.Starts <= DateTimeOffset.UtcNow)
        {
            return Task.FromResult<IActionResult>(Problem(statusCode: 400, title: "Invalid slot time."));
        }
        return SaveAsync(() => operations.CreateSlotAsync(HostId, courtId, request.Starts,
            request.Ends, request.Price, cancellationToken), 201);
    }

    [HttpPut("courts/{courtId:guid}/slots/{id:guid}/blocked")]
    public Task<IActionResult> BlockSlot(Guid courtId, Guid id, BlockRequest request, CancellationToken cancellationToken) =>
        SaveAsync(() => operations.SetSlotBlockedAsync(HostId, courtId, id, request.Blocked!.Value,
            request.Reason?.Trim(), cancellationToken));

    [HttpGet("bookings")]
    public async Task<IActionResult> Bookings(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1) =>
        Ok(await operations.BookingsAsync(HostId, page, cancellationToken));

    [HttpGet("venues/{venueId:guid}/services")]
    public async Task<IActionResult> Services(Guid venueId, CancellationToken cancellationToken) =>
        Ok(await operations.ServicesAsync(HostId, venueId, cancellationToken));

    [HttpGet("services")]
    public async Task<IActionResult> AllServices(CancellationToken cancellationToken) =>
        Ok(await operations.AllServicesAsync(HostId, cancellationToken));

    [HttpPost("venues/{venueId:guid}/services")]
    public Task<IActionResult> CreateService(Guid venueId, ServiceRequest request, CancellationToken cancellationToken) =>
        SaveService(venueId, null, request, cancellationToken);

    [HttpPut("venues/{venueId:guid}/services/{id:guid}")]
    public Task<IActionResult> EditService(Guid venueId, Guid id, ServiceRequest request, CancellationToken cancellationToken) =>
        SaveService(venueId, id, request, cancellationToken);

    [HttpDelete("venues/{venueId:guid}/services/{id:guid}")]
    public async Task<IActionResult> DeleteService(Guid venueId, Guid id, CancellationToken cancellationToken)
    {
        var deleted = await operations.DeleteServiceAsync(HostId, venueId, id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    [HttpGet("courts/{courtId:guid}/pricing")]
    public async Task<IActionResult> Pricing(Guid courtId, CancellationToken cancellationToken) =>
        Ok(await operations.PricingAsync(HostId, courtId, cancellationToken));

    [HttpGet("pricing")]
    public async Task<IActionResult> AllPricing(CancellationToken cancellationToken,
        [FromQuery, Required] Guid? venueId, Guid? courtId = null,
        [Range(0, 6)] short? dayOfWeek = null, string? status = null)
    {
        var active = status?.ToLowerInvariant() switch
        {
            null or "" or "all" => null,
            "open" => true,
            "closed" => false,
            _ => (bool?)null
        };
        if (status is not (null or "" or "all" or "open" or "closed"))
            return Problem(statusCode: 400, title: "Unsupported pricing status filter.");
        return Ok(await operations.AllPricingAsync(HostId, venueId, courtId, dayOfWeek, active, cancellationToken));
    }

    [HttpGet("schedules")]
    public async Task<IActionResult> CalendarSchedules(CancellationToken cancellationToken,
        [FromQuery, Required] Guid? venueId, Guid? courtId = null,
        [Range(0, 6)] short? dayOfWeek = null) =>
        Ok(await operations.SchedulesForCalendarAsync(HostId, venueId!.Value, courtId, dayOfWeek, cancellationToken));

    [HttpGet("calendar")]
    public async Task<IActionResult> Calendar([FromQuery] DateTimeOffset from,
        [FromQuery] DateTimeOffset to, CancellationToken cancellationToken,
        [FromQuery, Required] Guid? venueId, Guid? courtId = null,
        [Range(0, 6)] short? dayOfWeek = null, string? status = null)
    {
        if (from >= to || to - from > TimeSpan.FromDays(31))
        {
            return Problem(statusCode: 400, title: "Calendar range must be between 1 and 31 days.");
        }
        if (status is not (null or "" or "all" or "available" or "booked" or "held" or "blocked" or "not_open"))
            return Problem(statusCode: 400, title: "Unsupported calendar status filter.");
        return Ok(await operations.CalendarAsync(HostId, from, to, venueId, courtId,
            dayOfWeek, status is null or "" or "all" ? null : status, cancellationToken));
    }

    [HttpGet("notifications")]
    public async Task<IActionResult> Notifications(CancellationToken cancellationToken) =>
        Ok(await operations.NotificationsAsync(HostId, cancellationToken));

    [HttpPost("courts/{courtId:guid}/pricing")]
    public Task<IActionResult> CreatePricing(Guid courtId, PricingRequest request, CancellationToken cancellationToken,
        [FromQuery] Guid? venueId = null) => SavePricing(courtId, venueId, null, request, cancellationToken);

    [HttpPut("courts/{courtId:guid}/pricing/{id:guid}")]
    public Task<IActionResult> EditPricing(Guid courtId, Guid id, PricingRequest request, CancellationToken cancellationToken,
        [FromQuery] Guid? venueId = null) => SavePricing(courtId, venueId, id, request, cancellationToken);

    [HttpDelete("courts/{courtId:guid}/pricing/{id:guid}")]
    public async Task<IActionResult> DeletePricing(Guid courtId, Guid id, CancellationToken cancellationToken,
        [FromQuery] Guid? venueId = null)
    {
        var deleted = await operations.DeletePricingAsync(HostId, venueId, courtId, id, cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    [HttpGet("reviews")]
    public async Task<IActionResult> Reviews(CancellationToken cancellationToken, [Range(1, 100000)] int page = 1) =>
        Ok(await operations.ReviewsAsync(HostId, page, cancellationToken));

    [HttpPut("reviews/{id:guid}/reply")]
    public Task<IActionResult> ReplyReview(Guid id, ReplyRequest request, CancellationToken cancellationToken) =>
        SaveAsync(() => operations.ReplyReviewAsync(HostId, id, request.Reply.Trim(), cancellationToken));

    private Guid HostId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    private Task<IActionResult> SaveCourt(Guid venueId, Guid? courtId, CourtRequest request,
        CancellationToken cancellationToken) =>
        SaveAsync(() => operations.SaveCourtAsync(HostId, venueId, courtId, request.SportId,
            request.Name.Trim(), request.Capacity, request.Indoor, request.BasePrice, request.Active,
            cancellationToken), courtId is null ? 201 : 200);

    private Task<IActionResult> SaveService(Guid venueId, Guid? id, ServiceRequest request,
        CancellationToken cancellationToken) =>
        SaveAsync(() => operations.SaveServiceAsync(HostId, venueId, id, request.Name.Trim(),
            request.Description?.Trim(), request.Price, request.Unit?.Trim(), request.Active,
            string.IsNullOrEmpty(request.Category) ? null : request.Category,
            cancellationToken), id is null ? 201 : 200);

    private Task<IActionResult> SavePricing(Guid courtId, Guid? venueId, Guid? id, PricingRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Ends <= request.Starts || request.EffectiveFrom > request.EffectiveTo)
        {
            return Task.FromResult<IActionResult>(Problem(statusCode: 400, title: "Invalid price rule period."));
        }
        return SaveAsync(() => operations.SavePricingAsync(HostId, venueId, courtId, id, request.Name.Trim(),
            request.DayOfWeek, request.Starts, request.Ends, request.Price, request.Priority,
            request.EffectiveFrom, request.EffectiveTo, request.Active, cancellationToken), id is null ? 201 : 200);
    }

    private async Task<IActionResult> SaveAsync(Func<Task<Guid?>> write, int status = 200)
    {
        try
        {
            var id = await write();
            return id is null ? NotFound() : StatusCode(status, new { id });
        }
        catch (PostgresException error) when (error.SqlState is PostgresErrorCodes.UniqueViolation or
            PostgresErrorCodes.ExclusionViolation)
        {
            return Problem(statusCode: 409, title: "The resource conflicts with an existing entry.");
        }
    }

    public sealed record CourtRequest([Range(1, long.MaxValue)] long SportId,
        [Required, StringLength(120)] string Name, [Range(1, 10000)] int Capacity,
        bool Indoor, [Range(0, 1e12)] decimal BasePrice, bool Active = true);
    public sealed record ScheduleRequest(TimeOnly Opens, TimeOnly Closes, int SlotDuration, bool Active = true);
    public sealed record SlotRequest(DateTimeOffset Starts, DateTimeOffset Ends, [Range(0, 1e12)] decimal Price);
    public sealed record BlockRequest([Required] bool? Blocked, [StringLength(500)] string? Reason);
    public sealed record ServiceRequest([Required, StringLength(120)] string Name,
        [StringLength(500)] string? Description, [Range(0, 1e12)] decimal Price,
        [StringLength(40)] string? Unit, bool Active = true,
        [RegularExpression("^(equipment|drinks|amenities|other|unclassified)$")]
        string? Category = null);
    public sealed record PricingRequest([Required, StringLength(120)] string Name,
        [Range(0, 6)] short? DayOfWeek, TimeOnly Starts, TimeOnly Ends,
        [Range(0, 1e12)] decimal Price, int Priority, DateOnly? EffectiveFrom, DateOnly? EffectiveTo,
        bool Active = true);
    public sealed record ReplyRequest([Required, StringLength(2000)] string Reply);
}
