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
            error.MessageText is "INVALID_BOOKING_STATUS" or "BOOKING_EXPIRED" or "INVALID_PAYMENT_AMOUNT" or "SLOT_NOT_AVAILABLE")
        {
            return Problem(statusCode: 409, title: error.MessageText);
        }
    }

    private string? ValidateCallback(out Dictionary<string, string> fields, out long amount)
    {
        amount = 0;
        fields = new Dictionary<string, string>(StringComparer.Ordinal);
        string? signature = null;
        foreach (var (key, value) in Request.Query)
        {
            if (!key.StartsWith("vnp_", StringComparison.Ordinal))
            {
                continue;
            }
            if (value.Count != 1)
            {
                return "97";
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
            return "97";
        }
        if (!fields.TryGetValue("vnp_Amount", out var rawAmount) ||
            !long.TryParse(rawAmount, NumberStyles.None, CultureInfo.InvariantCulture, out amount) ||
            amount <= 0 || amount % 100 != 0)
        {
            return "04";
        }
        if (!fields.TryGetValue("vnp_TxnRef", out var reference) || reference.Length is 0 or > 100 ||
            !fields.TryGetValue("vnp_ResponseCode", out var response) || response.Length != 2 || !response.All(char.IsAsciiDigit) ||
            !fields.TryGetValue("vnp_TransactionStatus", out var status) || status.Length != 2 || !status.All(char.IsAsciiDigit))
        {
            return "99";
        }

        return null;
    }

    // The browser redirect is informational. Only the signed IPN can settle a payment.
    [HttpGet("return")]
    public async Task<IActionResult> PaymentReturn(CancellationToken cancellationToken)
    {
        const string page = "https://sportgo-five.vercel.app/payment-result.html";
        Response.Headers["Referrer-Policy"] = "no-referrer";
        if (!gateway.IsConfigured || ValidateCallback(out var fields, out var amount) != null)
            return Redirect(page + "?result=invalid");

        var booking = await payments.FindBookingAsync(fields["vnp_TxnRef"], amount / 100m, cancellationToken);
        if (booking is null) return Redirect(page + "?result=invalid");

        var result = fields["vnp_ResponseCode"] switch
        {
            "24" => "cancelled",
            "00" when fields["vnp_TransactionStatus"] == "00" => "pending",
            _ => "failed"
        };
        return Redirect($"{page}?booking={booking:D}&result={result}");
    }

    [HttpGet("ipn")]
    public async Task<IActionResult> Ipn(CancellationToken cancellationToken)
    {
        if (!gateway.IsConfigured)
        {
            return Ack("99", "Service unavailable");
        }

        var errorCode = ValidateCallback(out var fields, out var amount);
        if (errorCode != null)
            return Ack(errorCode, errorCode switch
            {
                "97" => "Invalid signature",
                "04" => "Invalid amount",
                _ => "Invalid notification"
            });

        var reference = fields["vnp_TxnRef"];
        var response = fields["vnp_ResponseCode"];
        var status = fields["vnp_TransactionStatus"];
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
