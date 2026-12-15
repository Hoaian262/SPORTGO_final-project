using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using SportGo.Api.Repositories;
using SportGo.Api.Services;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "customer")]
[Route("api/bookings")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class BookingsController(BookingRepository bookings, BookingService service,
    ILogger<BookingsController> logger) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1, [Range(1, 100)] int pageSize = 20) =>
        Ok(new { items = await bookings.ListAsync(CustomerId, page, pageSize, cancellationToken), page, pageSize });

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Find(Guid id, CancellationToken cancellationToken)
    {
        var details = await bookings.FindAsync(CustomerId, id, cancellationToken);
        return details is null ? NotFound() : Ok(details.Value);
    }

    [HttpPost]
    public async Task<IActionResult> Create(CreateBooking request, CancellationToken cancellationToken)
    {
        if (request.VenueId == Guid.Empty || request.SlotIds.Any(id => id == Guid.Empty) ||
            request.SlotIds.Distinct().Count() != request.SlotIds.Length)
        {
            return Problem(statusCode: 400, title: "INVALID_SLOT_SELECTION");
        }

        return await ExecuteAsync(
            () => service.CreateAsync(CustomerId, request.VenueId, request.SlotIds,
                request.ContactName, request.ContactPhone, request.ContactEmail, request.Note, cancellationToken),
            booking => CreatedAtAction(nameof(Find),
                new { id = booking.GetProperty("booking_id").GetGuid() }, booking));
    }

    [HttpPut("{id:guid}/checkout")]
    public Task<IActionResult> Checkout(Guid id, CheckoutRequest request, CancellationToken cancellationToken)
    {
        if (request.Services.Any(item => item is null || item.ServiceId == Guid.Empty))
        {
            return Task.FromResult<IActionResult>(Problem(statusCode: 400, title: "INVALID_SERVICES"));
        }

        return ExecuteAsync(() => service.CheckoutAsync(CustomerId, id,
            request.Services.Select(item => (item.ServiceId, item.Quantity)), request.VoucherCode,
            cancellationToken), value => Ok(value));
    }

    [HttpPost("{id:guid}/cancel")]
    public Task<IActionResult> Cancel(Guid id, CancelRequest request, CancellationToken cancellationToken) =>
        ExecuteAsync(() => bookings.RequestCancellationAsync(CustomerId, id, request.Reason.Trim(), cancellationToken),
            value => Ok(value));

    [HttpDelete("{id:guid}")]
    public Task<IActionResult> AbandonPending(Guid id, CancellationToken cancellationToken) =>
        ExecuteAsync(() => bookings.AbandonPendingAsync(CustomerId, id, cancellationToken),
            _ => NoContent());

    private Guid CustomerId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    private async Task<IActionResult> ExecuteAsync(Func<Task<JsonElement?>> operation,
        Func<JsonElement, IActionResult> respond)
    {
        try
        {
            var result = await operation();
            return result is null ? Problem(statusCode: 500) : respond(result.Value);
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.RaiseException)
        {
            var status = error.MessageText switch
            {
                "BOOKING_NOT_FOUND" or "ACCESS_DENIED" or "VENUE_NOT_AVAILABLE" or "SLOT_NOT_FOUND" => 404,
                "INVALID_CUSTOMER" or "INVALID_ACTOR" => 403,
                "INVALID_CONTACT_INFORMATION" or "INVALID_SLOT_SELECTION" or
                    "DUPLICATE_OR_NULL_SLOT" or "SLOT_VENUE_MISMATCH" or "INVALID_SERVICES" or
                    "TOO_MANY_SERVICES" or "INVALID_SERVICE_QUANTITY" or "DUPLICATE_SERVICE" or
                    "INVALID_CANCELLATION_REASON" => 400,
                "SLOT_NOT_AVAILABLE" or "SLOT_IN_THE_PAST" or "COURT_NOT_AVAILABLE" or
                    "BOOKING_EXPIRED" or "INVALID_BOOKING_STATUS" or "CANCELLATION_NOT_ALLOWED" or
                    "CANCELLATION_REQUEST_ALREADY_PENDING" or "PAYMENT_ALREADY_INITIATED" or
                    "SERVICE_NOT_AVAILABLE" or "BOOKING_ALREADY_STARTED" or
                    "BOOKING_CANNOT_BE_CANCELLED" or "SUCCESSFUL_PAYMENT_NOT_FOUND" or
                    "BOOKING_SLOT_INCONSISTENCY" or "PAYMENT_STATUS_INCONSISTENCY" => 409,
                "INVALID_VOUCHER" or "MIN_ORDER_NOT_MET" or "VOUCHER_USAGE_LIMIT" or
                    "USER_VOUCHER_LIMIT" or "INVALID_DISCOUNT_AMOUNT" => 422,
                _ => 0
            };
            if (status == 0)
            {
                throw;
            }
            return Problem(statusCode: status, title: error.MessageText);
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UndefinedFunction ||
            error.SqlState == PostgresErrorCodes.UndefinedTable ||
            error.SqlState == PostgresErrorCodes.InvalidTextRepresentation)
        {
            logger.LogError(error, "Booking operation requires the latest database migration. SQL state: {SqlState}", error.SqlState);
            return Problem(statusCode: 503, title: "DATABASE_MIGRATION_REQUIRED");
        }
    }

    public sealed record CreateBooking(Guid VenueId,
        [Required, MinLength(1), MaxLength(12)] Guid[] SlotIds,
        [Required, StringLength(120)] string ContactName,
        [Required, Phone, StringLength(30)] string ContactPhone,
        [EmailAddress, StringLength(254)] string? ContactEmail,
        [StringLength(500)] string? Note);
    public sealed record CheckoutRequest(
        [Required, MaxLength(20)] ServiceSelection[] Services,
        [StringLength(60)] string? VoucherCode);
    public sealed record ServiceSelection(Guid ServiceId, [Range(1, 20)] int Quantity);
    public sealed record CancelRequest([Required, StringLength(300)] string Reason);
}
