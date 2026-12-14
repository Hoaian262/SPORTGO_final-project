using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Data;
using SportGo.Api.Repositories;
using SportGo.Api.Services;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "host")]
[Route("api/host/business-insights")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class HostBusinessInsightsController(DbConnectionFactory database) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken cancellationToken, int days = 30)
    {
        if (days is not (7 or 30 or 90))
            return Problem(statusCode: 400, title: "Chọn kỳ phân tích 7, 30 hoặc 90 ngày.");
        var profile = (UserProfile)HttpContext.Items[typeof(UserProfile)]!;
        var today = DateTimeOffset.UtcNow.ToOffset(TimeSpan.FromHours(7)).Date;
        var end = new DateTimeOffset(today, TimeSpan.FromHours(7));
        var start = end.AddDays(-days);
        var snapshot = await new HostBusinessInsightsRepository(database).ReadAsync(profile.Id, start, end, days, cancellationToken);
        var m = snapshot.Metrics;
        return Ok(new
        {
            mode = "data-analysis-demo", hostName = profile.FullName,
            generatedAt = DateTimeOffset.UtcNow, days,
            period = new { start = start.ToString("yyyy-MM-dd"), end = end.AddDays(-1).ToString("yyyy-MM-dd"),
                previousStart = start.AddDays(-days).ToString("yyyy-MM-dd"), previousEnd = start.AddDays(-1).ToString("yyyy-MM-dd") },
            metrics = m,
            collectedChangePercent = m.PreviousCollectedAmount > 0
                ? (decimal?)Math.Round((m.CollectedAmount - m.PreviousCollectedAmount) / m.PreviousCollectedAmount * 100, 1) : null,
            bookingChangePercent = m.PreviousBookings > 0
                ? (decimal?)Math.Round((m.Bookings - m.PreviousBookings) * 100m / m.PreviousBookings, 1) : null,
            cancelledPercent = m.Bookings > 0 ? (decimal?)Math.Round(m.CancelledBookings * 100m / m.Bookings, 1) : null,
            bookedSlotPercent = m.AvailableSlots > 0 ? (decimal?)Math.Round(m.BookedSlots * 100m / m.AvailableSlots, 1) : null,
            bands = snapshot.Bands, venues = snapshot.Venues, advice = HostBusinessAdvisor.Analyze(snapshot)
        });
    }
}
