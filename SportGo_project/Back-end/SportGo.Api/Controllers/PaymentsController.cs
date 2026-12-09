using System.Globalization;
using System.Net;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using SportGo.Api.Repositories;
using SportGo.Api.Services;

namespace SportGo.Api.Controllers;

[ApiController]
[Route("api/payments/vnpay")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class PaymentsController(PaymentRepository payments, VnPayService gateway) : ControllerBase
{
    [HttpPost("{bookingId:guid}")]
    [Authorize(Policy = "customer")]
    public async Task<IActionResult> Start(Guid bookingId, CancellationToken cancellationToken)
    {
        if (!gateway.IsConfigured)
        {
            return Problem(statusCode: 503, title: "VNPay Sandbox is unavailable.");
        }

        var profile = (UserProfile)HttpContext.Items[typeof(UserProfile)]!;
        try
        {
            var payment = await payments.StartAsync(bookingId, profile.Id, cancellationToken);
            return payment is null ? NotFound() : Ok(new
            {
                paymentUrl = gateway.CreateUrl(payment, HttpContext.Connection.RemoteIpAddress ?? IPAddress.Loopback),
                payment.TransactionRef,
                payment.ExpiresAt
            });
        }
        catch (InvalidPaymentHoldException)
        {
            return Problem(statusCode: 409, title: "SLOT_NOT_AVAILABLE");
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.RaiseException &&
            error.MessageText is "INVALID_BOOKING_STATUS" or "BOOKING_EXPIRED" or "INVALID_PAYMENT_AMOUNT")
        {
            return Problem(statusCode: 409, title: error.MessageText);
        }
    }

    [HttpGet("ipn")]
    public async Task<IActionResult> Ipn(CancellationToken cancellationToken)
    {
        if (!gateway.IsConfigured)
        {
            return Ack("99", "Service unavailable");
        }

        var fields = new Dictionary<string, string>(StringComparer.Ordinal);
        string? signature = null;
        foreach (var (key, value) in Request.Query)
        {
            if (!key.StartsWith("vnp_", StringComparison.Ordinal))
            {
                continue;
            }
            if (value.Count != 1)
            {
                return Ack("97", "Invalid signature");
            }
            if (key == "vnp_SecureHash")
            {
                signature = value[0];
            }
            else if (key != "vnp_SecureHashType")
            {
                fields.Add(key, value[0] ?? "");
            }
        }
        if (!gateway.Verify(fields, signature))
        {
            return Ack("97", "Invalid signature");
        }
        if (!fields.TryGetValue("vnp_Amount", out var rawAmount) ||
            !long.TryParse(rawAmount, NumberStyles.None, CultureInfo.InvariantCulture, out var amount) ||
            amount <= 0 || amount % 100 != 0)
        {
            return Ack("04", "Invalid amount");
        }
        if (!fields.TryGetValue("vnp_TxnRef", out var reference) || reference.Length is 0 or > 100 ||
            !fields.TryGetValue("vnp_ResponseCode", out var response) || response.Length != 2 ||
            !fields.TryGetValue("vnp_TransactionStatus", out var status) || status.Length != 2)
        {
            return Ack("99", "Invalid notification");
        }

        try
        {
            var alreadyProcessed = await payments.ConfirmAsync(reference, amount / 100m, response, status,
                fields.GetValueOrDefault("vnp_TransactionNo"), fields.GetValueOrDefault("vnp_BankCode"),
                JsonSerializer.Serialize(fields), cancellationToken);
            return alreadyProcessed ? Ack("02", "Order already confirmed") : Ack("00", "Confirm success");
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.RaiseException)
        {
            return error.MessageText switch
            {
                "PAYMENT_NOT_FOUND" => Ack("01", "Order not found"),
                "PAYMENT_AMOUNT_MISMATCH" => Ack("04", "Invalid amount"),
                _ => Ack("99", "Unable to process notification")
            };
        }
    }

    private IActionResult Ack(string code, string message) =>
        Ok(new Dictionary<string, string> { ["RspCode"] = code, ["Message"] = message });
}
