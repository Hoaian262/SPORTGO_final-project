using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;
using SportGo.Api.Services;
using System.Net;
using System.Text.Json;
using Npgsql;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "admin")]
[Route("api/admin")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminController(ManagementRepository management, AdminOperationsRepository operations,
    SupabaseAdminUsersService authUsers, VnPayService gateway) : ControllerBase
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

    /// <summary>Returns Admin KPI cards, short-term trends, sport mix and actionable work queues.</summary>
    [HttpGet("overview")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> Overview(CancellationToken cancellationToken,
        [Range(7, 30)] int days = 7) =>
        Ok(await operations.OverviewAsync(days, cancellationToken));

    /// <summary>Returns filtered financial reconciliation and venue/voucher performance reports.</summary>
    [HttpGet("reports")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<IActionResult> Reports(CancellationToken cancellationToken,
        DateOnly? from = null, DateOnly? to = null, Guid? venueId = null, long? sportId = null,
        [RegularExpression("^(completed|cancelled|expired)$")] string? status = null,
        [StringLength(80)] string? voucherCode = null)
    {
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(7));
        var start = from ?? today.AddDays(-29);
        var end = to ?? today;
        if (end < start || end.DayNumber - start.DayNumber > 365)
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "Khoảng thời gian không hợp lệ (tối đa 366 ngày).",
                detail: "Ngày kết thúc phải bằng hoặc sau ngày bắt đầu.");

        return Ok(await operations.ReportAsync(start, end, venueId, sportId, status,
            string.IsNullOrWhiteSpace(voucherCode) ? null : voucherCode.Trim(), cancellationToken));
    }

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

    /// <summary>Returns the full submitted venue application for administrative review.</summary>
    [HttpGet("venues/{id:guid}/review-details")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> VenueReviewDetails(Guid id, CancellationToken cancellationToken)
    {
        var details = await management.FindVenueReviewDetailsAsync(id, cancellationToken);
        return details is null ? NotFound() : Ok(details.Value);
    }

    [HttpPost("venues/{id:guid}/review")]
    public async Task<IActionResult> Review(Guid id, VenueReviewRequest request, CancellationToken cancellationToken)
    {
        if (request.Approve is false && string.IsNullOrWhiteSpace(request.Reason))
        {
            return Problem(statusCode: 400, title: "Provide a reason for rejecting the venue.");
        }

        if (request.Approve is true && !await management.HasPublishableCourtAsync(id, cancellationToken))
        {
            return Problem(statusCode: StatusCodes.Status409Conflict,
                title: "Địa điểm cần ít nhất một sân con đang hoạt động thuộc môn thể thao đang bật trước khi được duyệt.");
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

    [HttpGet("cancellation-requests")]
    public async Task<IActionResult> CancellationRequests(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1) => Ok(await operations.CancellationRequestsAsync(page, cancellationToken));

    [HttpPost("cancellation-requests/{requestId:guid}/approve")]
    public Task<IActionResult> ApproveCancellation(Guid requestId, CancellationToken cancellationToken) =>
        RunCancellationAction(() => operations.ApproveCancellationAsync(AdminId, requestId, cancellationToken));

    [HttpPost("cancellation-requests/{requestId:guid}/reject")]
    public Task<IActionResult> RejectCancellation(Guid requestId, CancellationRequest request, CancellationToken cancellationToken) =>
        string.IsNullOrWhiteSpace(request.Reason)
            ? Task.FromResult<IActionResult>(Problem(statusCode: 400, title: "Vui lòng nhập lý do từ chối."))
            : RunCancellationAction(() => operations.RejectCancellationAsync(AdminId, requestId, request.Reason.Trim(), cancellationToken));

    private Guid AdminId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    private async Task<IActionResult> RunCancellationAction(Func<Task<JsonElement?>> action)
    {
        try { return Ok((await action())!.Value); }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.RaiseException)
        {
            var code = error.MessageText;
            var status = code is "INVALID_ACTOR" ? 403 : code is "CANCELLATION_REQUEST_NOT_FOUND" ? 404 :
                code is "INVALID_REJECTION_REASON" ? 400 : 409;
            return Problem(statusCode: status, title: code);
        }
    }

    public sealed record CancellationRequest([StringLength(1000)] string? Reason);

    [HttpGet("bookings/{id:guid}")]
    public async Task<IActionResult> BookingDetails(Guid id, CancellationToken cancellationToken)
    {
        var booking = await operations.FindBookingAsync(id, cancellationToken);
        return booking is null ? NotFound() : Ok(booking.Value);
    }

    [HttpPost("bookings/{bookingId:guid}/refunds/{refundId:guid}/process")]
    public async Task<IActionResult> ProcessRefund(Guid bookingId, Guid refundId,
        RefundProcessRequest request, CancellationToken cancellationToken)
    {
        if (!HttpContext.Items.TryGetValue(typeof(UserProfile), out var profileValue) || profileValue is not UserProfile profile)
            return Unauthorized();
        var payment = await operations.FindRefundPaymentAsync(bookingId, refundId, cancellationToken);
        if (payment is null) return NotFound();
        if (payment.BookingStatus != "cancelled_refund_pending" || payment.PaymentStatus != "success" ||
            payment.RefundStatus != "pending" ||
            !payment.Provider.Equals("vnpay", StringComparison.OrdinalIgnoreCase) || payment.Amount <= 0)
            return Conflict(new ProblemDetails { Status = 409, Title = "Đơn không đủ điều kiện hoàn tiền qua VNPay." });
        if (!gateway.IsRefundConfigured)
            return Problem(statusCode: 503, title: "VNPay Refund Sandbox chưa được cấu hình.");

        try
        {
            var response = await gateway.RefundAsync(payment.TransactionRef, payment.Amount,
                payment.TransactionAt, request.Note?.Trim() is { Length: > 0 } note
                    ? $"{payment.Reason} | Admin: {note}" : payment.Reason,
                profile.Id.ToString(), HttpContext.Connection.RemoteIpAddress ?? IPAddress.Loopback,
                cancellationToken);
            var code = response.TryGetProperty("vnp_ResponseCode", out var responseCode) ? responseCode.GetString() : null;
            var transactionStatus = response.TryGetProperty("vnp_TransactionStatus", out var transactionState)
                ? transactionState.GetString() : null;
            if (code == "00" && transactionStatus == "00")
            {
                if (!await operations.CompleteRefundAsync(refundId, bookingId, payment.PaymentId,
                    profile.Id, cancellationToken))
                {
                    return Conflict(new ProblemDetails { Status = 409,
                        Title = "Yêu cầu hoàn tiền đã được xử lý hoặc giao dịch không còn hợp lệ." });
                }
                return Ok(new { status = "refunded", message = "VNPay đã xác nhận hoàn tiền thành công." });
            }
            if (code == "00" && transactionStatus is "05" or "06")
            {
                if (!await operations.MarkRefundProcessingAsync(refundId, bookingId, cancellationToken))
                {
                    return Conflict(new ProblemDetails { Status = 409,
                        Title = "Yêu cầu hoàn tiền đã được xử lý hoặc giao dịch không còn hợp lệ." });
                }
                return Accepted(new { status = "processing", message = "VNPay đang xử lý; đơn chưa được đánh dấu đã hoàn tiền." });
            }
            return Conflict(new { status = "rejected", message = "VNPay chưa chấp nhận hoàn tiền.", code });
        }
        catch (HttpRequestException)
        {
            return Problem(statusCode: 502, title: "Không nhận được xác nhận từ VNPay. Hãy đối soát giao dịch trước khi thử lại.");
        }
        catch (InvalidOperationException)
        {
            return Problem(statusCode: 502, title: "Phản hồi VNPay không hợp lệ; đơn chưa được đánh dấu đã hoàn tiền.");
        }
    }

    public sealed record RefundProcessRequest([StringLength(300)] string? Note);

    [HttpPost("bookings/{bookingId:guid}/refunds/{refundId:guid}/reject")]
    public async Task<IActionResult> RejectRefund(Guid bookingId, Guid refundId,
        RefundProcessRequest request, CancellationToken cancellationToken)
    {
        if (!HttpContext.Items.TryGetValue(typeof(UserProfile), out var profileValue) || profileValue is not UserProfile profile)
            return Unauthorized();

        var payment = await operations.FindRefundPaymentAsync(bookingId, refundId, cancellationToken);
        if (payment is null) return NotFound();
        if (payment.BookingStatus != "cancelled_refund_pending" || payment.RefundStatus != "pending")
            return Conflict(new ProblemDetails { Status = 409, Title = "Yêu cầu hoàn tiền không còn chờ xử lý." });

        if (!await operations.RejectRefundAsync(refundId, bookingId, profile.Id, cancellationToken))
            return Conflict(new ProblemDetails { Status = 409, Title = "Yêu cầu hoàn tiền đã được xử lý." });

        return Ok(new { status = "rejected", message = "Đã từ chối yêu cầu hoàn tiền." });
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
