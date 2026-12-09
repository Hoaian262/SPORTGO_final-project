using System.Globalization;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using SportGo.Api.Data;
using SportGo.Api.Repositories;

namespace SportGo.Api.Services;

public sealed class VnPayService(IConfiguration configuration, IWebHostEnvironment environment)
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

    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(Merchant) && !string.IsNullOrWhiteSpace(Secret) &&
        Uri.TryCreate(PaymentUrl, UriKind.Absolute, out var uri) &&
        uri.Scheme == Uri.UriSchemeHttps && uri.Host == "sandbox.vnpayment.vn" &&
        uri.AbsolutePath == "/paymentv2/vpcpay.html" && uri.Query.Length == 0 &&
        uri.UserInfo.Length == 0 && uri.Fragment.Length == 0 &&
        Uri.TryCreate(ReturnUrl, UriKind.Absolute, out var returnUri) &&
        (returnUri.Scheme == Uri.UriSchemeHttps ||
         (environment.IsDevelopment() && returnUri.IsLoopback && returnUri.Scheme == Uri.UriSchemeHttp));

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
