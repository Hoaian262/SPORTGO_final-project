using System.Globalization;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Dapper;
using Npgsql;

namespace SportGo.Api.Services;

public record MailJob(Guid Id, Guid BookingId, string Kind, string Recipient, string Reference,
    string Venue, string Schedule, decimal Amount, int Attempts, DateTime CreatedAt);
public record MailResult(string State, string Reason, string? ProviderId = null);
public interface IEmailService
{
    Task<MailResult> SendAsync(MailJob job, CancellationToken token);
}

public sealed class EmailService(HttpClient client, IConfiguration config, IWebHostEnvironment environment) : IEmailService
{
    private const string ProductionSite = "https://sportgo-five.vercel.app/";
    private const string LocalSite = "http://localhost:18080/";

    public static bool UsesBrevo(IConfiguration config) =>
        string.Equals(config["Email:Provider"], "Brevo", StringComparison.OrdinalIgnoreCase);

    public static bool UsesMailpit(IConfiguration config, IWebHostEnvironment environment) =>
        environment.IsDevelopment() && config.GetValue<bool>("SportGo:DockerDevelopment");

    public static (string Subject, string Html, string Text) Render(MailJob job, bool local = false)
    {
        var (title, intro) = job.Kind switch
        {
            "booking" => ("Đặt sân thành công", "Sân đã được xác nhận. Bạn có thể xem lại lịch và thông tin đặt sân bên dưới."),
            "payment" => ("Thanh toán VNPay thành công", "SportGo đã ghi nhận thanh toán qua VNPay Sandbox. Đây là giao dịch thử nghiệm, không trừ tiền thật."),
            "host" => ("Có đơn đặt sân mới", "Một khách hàng vừa đặt sân thành công. Vui lòng kiểm tra lịch để chuẩn bị đón khách."),
            "cancel" => ("Đơn đặt sân đã hủy", "Đơn này đã được hủy. Nếu đơn đã thanh toán, SportGo sẽ hoàn tiền và gửi email xác nhận khi hoàn tất."),
            "refund" => ("Đơn đã hủy và đã hoàn tiền", "Đơn này đã được hủy và khoản thanh toán đã được hoàn tiền thành công."),
            _ => throw new ArgumentException("Unknown mail kind")
        };
        var subject = $"[SportGo] {title} · {job.Reference}";
        var host = job.Kind == "host";
        var url = (local ? LocalSite : ProductionSite) +
            (host ? "host/bookings.html" : $"checkout.html?booking={job.BookingId:D}");
        var cta = host ? "Quản lý lịch sân" : "Xem chi tiết đơn";
        var price = job.Amount.ToString("N0", CultureInfo.GetCultureInfo("vi-VN")) + " đ";
        var items = new[] { ("Mã đặt sân",job.Reference),("Địa điểm",job.Venue),
            ("Lịch sân (giờ Việt Nam)",job.Schedule), ("Tổng tiền",price) };
        var rows = string.Concat(items.Select(i => $"""
            <tr><td style="padding:12px 16px;border-bottom:1px solid #dce8df;overflow-wrap:anywhere">
            <span style="color:#49645e;font-size:13px">{i.Item1}</span><br>
            <strong>{WebUtility.HtmlEncode(i.Item2).Replace("\n","<br>")}</strong></td></tr>
            """));
        var html = $"""
            <!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
            <body style="margin:0;background:#f1f6f4;color:#103930;font:16px/1.55 Arial,sans-serif">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:18px 10px">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px">
            <tr><td style="background:#064e42;color:#fff;padding:18px 22px;border-radius:16px 16px 0 0;font-size:23px"><b>Sport<span style="color:#baf55c">Go</span></b></td></tr>
            <tr><td style="padding:22px;overflow-wrap:anywhere"><h1 style="margin:0;font-size:24px;line-height:1.3">{title}</h1><p>{intro}</p>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="table-layout:fixed;background:#f5faf7">{rows}</table>
            <p style="margin:24px 0"><a href="{url}" style="display:inline-block;background:#066453;color:#fff;padding:12px 18px;border-radius:9px;text-decoration:none;font-weight:bold">{cta}</a></p>
            <small style="color:#49645e">Đăng nhập bằng tài khoản SportGo của bạn để xem đơn. SportGo không yêu cầu cung cấp mật khẩu qua email.</small>
            </td></tr></table></td></tr></table></body></html>
            """;
        return (subject,html,$"{intro}\n{string.Join("\n",items.Select(i => $"{i.Item1}: {i.Item2}"))}\n{cta}: {url}");
    }

    public async Task<MailResult> SendAsync(MailJob job, CancellationToken token)
    {
        if (UsesMailpit(config, environment))
        {
            var preview = Render(job, local: true);
            using var smtp = new System.Net.Mail.SmtpClient("mailpit", 1025);
            using var message = new System.Net.Mail.MailMessage("dev@sportgo.test", job.Recipient,
                preview.Subject, preview.Html)
                { IsBodyHtml = true };
            await smtp.SendMailAsync(message, token);
            return new("accepted", "mailpit");
        }
        var brevo = UsesBrevo(config);
        if (brevo && (string.IsNullOrWhiteSpace(config["Email:BrevoApiKey"]) ||
                      string.IsNullOrWhiteSpace(config["Email:From"])))
            return new("blocked", "missing_brevo_config");
        var sender = config["Email:From"] ?? "onboarding@resend.dev";
        var testAddress = config["Email:TestRecipient"];
        if (!string.IsNullOrWhiteSpace(testAddress)
            ? !string.Equals(testAddress.Trim(),job.Recipient,StringComparison.OrdinalIgnoreCase)
            : sender.EndsWith("@resend.dev",StringComparison.OrdinalIgnoreCase) || config["Email:Live"] != "true")
            return new("blocked","recipient_policy");

        var (subject,html,text) = Render(job);
        if (brevo)
        {
            using var mail = new HttpRequestMessage(HttpMethod.Post, "https://api.brevo.com/v3/smtp/email");
            mail.Headers.Add("api-key", config["Email:BrevoApiKey"]);
            mail.Content = JsonContent.Create(new {
                sender = new { name = "SportGo", email = sender },
                to = new[] { new { email = job.Recipient } }, subject,
                htmlContent = html, textContent = text,
                headers = new { idempotencyKey = job.Id.ToString() }
            });
            using var result = await client.SendAsync(mail, token);
            var code = (int)result.StatusCode;
            if (!result.IsSuccessStatusCode)
                return new(code is 408 or 429 or >= 500 ? "queued" : "failed", $"http_{code}");
            var receipt = await result.Content.ReadFromJsonAsync<JsonElement>(token);
            if (receipt.TryGetProperty("messageId", out var mid) && mid.ValueKind == JsonValueKind.String
                && !string.IsNullOrWhiteSpace(mid.GetString()))
                return new("accepted", "accepted", mid.GetString());
            return new("failed", "missing_id");
        }
        using var request = new HttpRequestMessage(HttpMethod.Post,"https://api.resend.com/emails");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer",config["Email:ApiKey"]);
        request.Headers.Add("Idempotency-Key",$"sportgo/{job.Id:N}");
        request.Content = JsonContent.Create(new { from = $"SportGo <{sender}>", to = new[]{job.Recipient}, subject, html, text });
        using var response = await client.SendAsync(request,token);
        var status = (int)response.StatusCode;
        if (response.IsSuccessStatusCode)
        {
            var data = await response.Content.ReadFromJsonAsync<JsonElement>(token);
            if (data.TryGetProperty("id",out var id) && id.TryGetGuid(out var guid))
                return new("accepted","accepted",guid.ToString());
            return new("queued","missing_id");
        }
        return new(status is 408 or 409 or 429 or >=500 ? "queued" : "failed",$"http_{status}");
    }
}

public sealed class MailWorker(NpgsqlDataSource database, IServiceScopeFactory scopes,
    IConfiguration config, ILogger<MailWorker> log, IWebHostEnvironment environment) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken token)
    {
        var keyName = EmailService.UsesBrevo(config)
            ? "Email:BrevoApiKey" : "Email:ApiKey";
        if (!EmailService.UsesMailpit(config, environment) && string.IsNullOrWhiteSpace(config[keyName])) return;
        while (!token.IsCancellationRequested)
        {
            var delay = 15;
            try { if (await DispatchAsync(token)) delay = 1; }
            catch (Exception ex) when (!token.IsCancellationRequested)
            {
                log.LogWarning("Mail worker unavailable ({Type})",ex.GetType().Name);
                delay = 60;
            }
            await Task.Delay(TimeSpan.FromSeconds(delay),token);
        }
    }

    public async Task<bool> DispatchAsync(CancellationToken token)
    {
        MailJob? job;
        await using (var db = await database.OpenConnectionAsync(token))
        {
            job = await db.QuerySingleOrDefaultAsync<MailJob>(new CommandDefinition("""
                update sportgo_mail.outbox set state='sending',attempts=attempts+1,due_at=now()+interval '2 minutes'
                where id=(select id from sportgo_mail.outbox where state in ('queued','sending')
                    and due_at<=now() order by due_at for update skip locked limit 1)
                returning id,booking_id as BookingId,kind,recipient,reference,venue,schedule,amount,attempts,
                    created_at as CreatedAt
                """, cancellationToken:token));
        }
        if (job is null) return false;
        MailResult outcome;
        try
        {
            using var scope = scopes.CreateScope();
            outcome = job.Attempts > 5 || job.CreatedAt < DateTime.UtcNow.AddHours(-23)
                ? new("failed","retry_window")
                : await scope.ServiceProvider.GetRequiredService<IEmailService>().SendAsync(job,token);
        }
        catch (Exception ex) when (!token.IsCancellationRequested)
        {
            outcome = new("queued",ex.GetType().Name);
        }
        var state = job.Attempts >= 5 && outcome.State=="queued" ? "failed" : outcome.State;
        await using var connection = await database.OpenConnectionAsync(token);
        await connection.ExecuteAsync(new CommandDefinition("""
            update sportgo_mail.outbox set state=@state,last_result=@Reason,provider_id=@ProviderId,
                accepted_at=case when @state='accepted' then now() end,
                due_at=now()+make_interval(secs=>@delay)
            where id=@Id and attempts=@Attempts and state='sending'
            """,new { state,outcome.Reason,outcome.ProviderId,job.Id,job.Attempts,
                delay=30*Math.Pow(3,Math.Min(job.Attempts-1,4)) },cancellationToken:token));
        log.LogInformation("Mail {Id} {Kind} attempt {Attempt}: {State} ({Reason})",
            job.Id,job.Kind,job.Attempts,state,outcome.Reason);
        return true;
    }
}
