using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using SportGo.Api.Data;
using SportGo.Api.Repositories;

namespace SportGo.Api.Services;

public sealed class VnPayService(IConfiguration configuration, IWebHostEnvironment environment, IHttpClientFactory clients)
{
    private static readonly TimeZoneInfo Vietnam = TimeZoneInfo.FindSystemTimeZoneById("Asia/Ho_Chi_Minh");

    private string? Setting(string key, string localKey) =>
        configuration[$"VnPay:{key}"] ?? (environment.IsDevelopment()
            ? DatabaseConfiguration.ReadLocalSetting(Path.GetFullPath("../.env",
                environment.ContentRootPath), localKey)
            : null);

    private string? Merchant => Setting("TmnCode", "VNP_TMN_CODE");
    private string? Secret => Setting("HashSecret", "VNP_HASH_SECRET");
    private string? PaymentUrl => Setting("Url", "VNP_URL");
    private string? ReturnUrl => Setting("ReturnUrl", "VNP_RETURN_URL");
    private string? ApiUrl => Setting("ApiUrl", "VNP_API_URL");

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Merchant) && !string.IsNullOrWhiteSpace(Secret) &&
        Uri.TryCreate(PaymentUrl, UriKind.Absolute, out var uri) &&
        uri.Scheme == Uri.UriSchemeHttps && uri.Host == "sandbox.vnpayment.vn" &&
        uri.AbsolutePath == "/paymentv2/vpcpay.html" && uri.Query.Length == 0 &&
        uri.UserInfo.Length == 0 && uri.Fragment.Length == 0 &&
        Uri.TryCreate(ReturnUrl, UriKind.Absolute, out var returnUri) &&
        (returnUri.Scheme == Uri.UriSchemeHttps ||
         (environment.IsDevelopment() && returnUri.IsLoopback && returnUri.Scheme == Uri.UriSchemeHttp));

    public bool IsRefundConfigured => IsConfigured &&
        Uri.TryCreate(ApiUrl, UriKind.Absolute, out var apiUri) && apiUri.Scheme == "https" &&
        apiUri.Host == "sandbox.vnpayment.vn" && apiUri.AbsolutePath == "/merchant_webapi/api/transaction";

    public async Task<JsonElement> RefundAsync(string reference, decimal amount, DateTime transactionAt,
        string reason, string admin, IPAddress ipAddress, CancellationToken cancellationToken)
    {
        var fields = new Dictionary<string, string>
        {
            ["vnp_RequestId"] = Guid.NewGuid().ToString("N"), ["vnp_Version"] = "2.1.0",
            ["vnp_Command"] = "refund", ["vnp_TmnCode"] = Merchant!, ["vnp_TransactionType"] = "02",
            ["vnp_TxnRef"] = reference,
            ["vnp_Amount"] = (amount * 100m).ToString("0", CultureInfo.InvariantCulture),
            ["vnp_TransactionDate"] = FormatTime(transactionAt), ["vnp_CreateBy"] = admin,
            ["vnp_CreateDate"] = FormatTime(DateTime.UtcNow),
            ["vnp_IpAddr"] = ipAddress.IsIPv4MappedToIPv6 ? ipAddress.MapToIPv4().ToString() : ipAddress.ToString(),
            ["vnp_OrderInfo"] = reason
        };
        fields["vnp_SecureHash"] = Convert.ToHexStringLower(Sign(string.Join('|', new[]
        {
            fields["vnp_RequestId"], fields["vnp_Version"], fields["vnp_Command"], fields["vnp_TmnCode"],
            fields["vnp_TransactionType"], fields["vnp_TxnRef"], fields["vnp_Amount"], "",
            fields["vnp_TransactionDate"], fields["vnp_CreateBy"], fields["vnp_CreateDate"],
            fields["vnp_IpAddr"], fields["vnp_OrderInfo"]
        })));
        using var response = await clients.CreateClient(nameof(VnPayService)).PostAsJsonAsync(ApiUrl, fields, cancellationToken);
        response.EnsureSuccessStatusCode();
        var result = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken: cancellationToken);
        if (!VerifyApiResponse(result)) throw new InvalidOperationException("VNPay refund response signature is invalid.");
        return result;
    }

    private bool VerifyApiResponse(JsonElement result)
    {
        string[] keys = ["vnp_ResponseId", "vnp_Command", "vnp_ResponseCode", "vnp_Message", "vnp_TmnCode",
            "vnp_TxnRef", "vnp_Amount", "vnp_BankCode", "vnp_PayDate", "vnp_TransactionNo",
            "vnp_TransactionType", "vnp_TransactionStatus", "vnp_OrderInfo"];
        var values = keys.Select(key => result.TryGetProperty(key, out var value) ? value.ToString() : "").ToArray();
        if (!result.TryGetProperty("vnp_SecureHash", out var hash) || hash.GetString()?.Length != 128) return false;
        Span<byte> expected = stackalloc byte[64];
        var signature = hash.GetString()!;
        return Convert.FromHexString(signature, expected, out _, out var written) ==
                   System.Buffers.OperationStatus.Done && written == expected.Length &&
               CryptographicOperations.FixedTimeEquals(Sign(string.Join('|', values)), expected);
    }

    public string CreateUrl(PendingPayment payment, IPAddress ipAddress)
    {
        var parameters = new Dictionary<string, string>
        {
            ["vnp_Version"] = "2.1.0",
            ["vnp_Command"] = "pay",
            ["vnp_TmnCode"] = Merchant!,
            ["vnp_Amount"] = (payment.Amount * 100m).ToString("0", CultureInfo.InvariantCulture),
            ["vnp_CurrCode"] = "VND",
            ["vnp_TxnRef"] = payment.TransactionRef,
            ["vnp_OrderInfo"] = $"Thanh toan SportGo {payment.TransactionRef}",
            ["vnp_OrderType"] = "other",
            ["vnp_Locale"] = "vn",
            ["vnp_ReturnUrl"] = ReturnUrl!,
            ["vnp_IpAddr"] = ipAddress.IsIPv4MappedToIPv6 ? ipAddress.MapToIPv4().ToString() : ipAddress.ToString(),
            ["vnp_CreateDate"] = FormatTime(DateTime.UtcNow),
            ["vnp_ExpireDate"] = FormatTime(payment.ExpiresAt)
        };
        var query = Canonicalize(parameters);
        return $"{PaymentUrl}?{query}&vnp_SecureHash={Convert.ToHexStringLower(Sign(query))}";
    }

    public bool Verify(IReadOnlyDictionary<string, string> parameters, string? signature)
    {
        if (signature?.Length != 128 || parameters.GetValueOrDefault("vnp_TmnCode") != Merchant)
        {
            return false;
        }

        Span<byte> expected = stackalloc byte[64];
        return Convert.FromHexString(signature, expected, out _, out var written) ==
                   System.Buffers.OperationStatus.Done && written == expected.Length &&
               CryptographicOperations.FixedTimeEquals(Sign(Canonicalize(parameters)), expected);
    }

    private static string FormatTime(DateTime utc) =>
        TimeZoneInfo.ConvertTimeFromUtc(utc, Vietnam).ToString("yyyyMMddHHmmss", CultureInfo.InvariantCulture);

    private static string Canonicalize(IEnumerable<KeyValuePair<string, string>> parameters) =>
        string.Join('&', parameters.Where(p => p.Value.Length != 0)
            .OrderBy(p => p.Key, StringComparer.Ordinal)
            .Select(p => $"{WebUtility.UrlEncode(p.Key)}={WebUtility.UrlEncode(p.Value)}"));

    private byte[] Sign(string data) =>
        HMACSHA512.HashData(Encoding.UTF8.GetBytes(Secret!), Encoding.UTF8.GetBytes(data));
}
