
using System.ComponentModel.DataAnnotations;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;
using SportGo.Api.Services;

namespace SportGo.Api.Controllers;

[ApiController]
[Route("api/auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AuthController(
    SupabaseAuthService auth,
    ProfileRepository profiles,
    RegistrationFlowStore registrationFlows,
    IConfiguration configuration,
    IWebHostEnvironment environment) : ControllerBase
{
    [HttpPost("register/start")]
    public async Task<IActionResult> StartRegistration(
        RegistrationEmail request,
        CancellationToken cancellationToken)
    {
        var flowId = registrationFlows.Create(request.Email.Trim());
        var configuredBase = configuration["Frontend:BaseUrl"];
        var frontendBase = configuredBase ?? (environment.IsDevelopment()
            ? configuration.GetValue<bool>("SportGo:DockerDevelopment")
                ? "http://localhost:18080"
                : "http://localhost:5500"
            : "https://sportgo-five.vercel.app");
        if (!Uri.TryCreate(frontendBase.TrimEnd('/') + "/", UriKind.Absolute, out var baseUri) ||
            (baseUri.Scheme != Uri.UriSchemeHttps && !(environment.IsDevelopment() && baseUri.IsLoopback && baseUri.Scheme == Uri.UriSchemeHttp)))
        {
            registrationFlows.Remove(flowId);
            return Problem(statusCode: 500, title: "Địa chỉ website chưa được cấu hình hợp lệ.");
        }

        var callback = new Uri(baseUri,
            "profile.html?view=register-confirm&challenge=" + Uri.EscapeDataString(flowId));
        var (status, _) = await auth.SendAsync(
            "otp?redirect_to=" + Uri.EscapeDataString(callback.AbsoluteUri),
            new { email = request.Email.Trim(), create_user = true },
            null,
            readSession: false,
            cancellationToken);
        if (status >= 400)
        {
            registrationFlows.Remove(flowId);
            return Problem(statusCode: status, title: status switch
            {
                429 => "Bạn vừa yêu cầu email xác nhận. Vui lòng chờ một chút rồi thử lại.",
                502 or 504 => "Chưa gửi được email xác nhận. Vui lòng thử lại sau.",
                _ => "Không thể gửi email xác nhận đến địa chỉ này. Vui lòng kiểm tra lại email."
            });
        }

        return Accepted(new { challengeId = flowId });
    }

    [HttpGet("register/status")]
    public IActionResult RegistrationStatus(
        [FromQuery, Required, RegularExpression("^[A-Za-z0-9_-]{43}$")] string challengeId)
    {
        var status = registrationFlows.Status(challengeId);
        return status is null ? NotFound() : Ok(status);
    }

    [HttpPost("register/verify-link")]
    public async Task<IActionResult> VerifyRegistrationLink(
        RegistrationLinkVerification request,
        CancellationToken cancellationToken)
    {
        if (registrationFlows.Find(request.ChallengeId) is null) return NotFound();
        var (status, session) = await auth.SendAsync("verify", new
        {
            type = request.Type,
            token_hash = request.TokenHash
        }, null, readSession: true, cancellationToken);
        if (status >= 400 || session is null)
            return Problem(statusCode: status is >= 400 and < 600 ? status : 400,
                title: "Liên kết xác nhận không hợp lệ hoặc đã hết hạn.");
        return Ok(session.Value);
    }

    [Authorize]
    [HttpPost("register/confirm")]
    public IActionResult ConfirmRegistrationEmail(
        RegistrationConfirmation request)
    {
        var flow = registrationFlows.Find(request.ChallengeId);
        if (flow is null) return NotFound();
        var profile = CurrentProfile();
        if (!string.Equals(flow.Email, User.FindFirst("email")?.Value, StringComparison.OrdinalIgnoreCase))
            return Forbid();
        if (!string.IsNullOrWhiteSpace(profile.FullName))
        {
            registrationFlows.Fail(request.ChallengeId, "Email này đã có tài khoản. Hãy đăng nhập.");
            return Conflict(new { title = "Email này đã có tài khoản. Hãy đăng nhập." });
        }

        var accessToken = AccessToken()!;
        if (!registrationFlows.MarkVerified(request.ChallengeId, flow.Email, accessToken,
                request.RefreshToken, request.ExpiresIn, profile.Id))
            return BadRequest();
        return Ok(new { state = "verified" });
    }

    [HttpPost("register/complete")]
    public async Task<IActionResult> CompleteRegistration(
        CompleteRegistrationRequest request,
        CancellationToken cancellationToken)
    {
        if (!registrationFlows.TryBeginCompletion(request.ChallengeId, out var flow) || flow is null ||
            string.IsNullOrWhiteSpace(flow.AccessToken))
            return Conflict(new { title = "Email chưa được xác nhận hoặc phiên đăng ký đã hết hạn." });

        var fullName = request.FullName.Trim();
        var (authStatus, _) = await auth.SendAsync("user", new
        {
            password = request.Password,
            data = new { full_name = fullName }
        }, flow.AccessToken, readSession: false, cancellationToken);
        if (authStatus >= 400)
        {
            registrationFlows.RetryCompletion(request.ChallengeId);
            return Problem(statusCode: authStatus, title: "Không thể lưu thông tin tài khoản. Vui lòng thử lại.");
        }

        var profile = await profiles.UpdateAsync(flow.UserId, fullName, null, null, cancellationToken);
        if (profile is null)
        {
            registrationFlows.RetryCompletion(request.ChallengeId);
            return Problem(statusCode: 500, title: "Không thể hoàn tất hồ sơ tài khoản.");
        }

        var session = new
        {
            access_token = flow.AccessToken,
            refresh_token = flow.RefreshToken,
            expires_in = flow.ExpiresIn,
            token_type = "bearer"
        };
        registrationFlows.Remove(request.ChallengeId);
        return Ok(session);
    }

    [HttpPost("register")]
    public Task<IActionResult> Register(
        RegisterRequest request,
        CancellationToken cancellationToken) =>
        ForwardAsync(
            "signup",
            new
            {
                email = request.Email.Trim(),
                password = request.Password,
                data = new { full_name = request.FullName.Trim() }
            },
            readSession: true,
            cancellationToken: cancellationToken);

    [HttpPost("login")]
    public Task<IActionResult> Login(
        Credentials request,
        CancellationToken cancellationToken) =>
        ForwardAsync(
            "token?grant_type=password",
            new
            {
                email = request.Email.Trim(),
                password = request.Password
            },
            readSession: true,
            cancellationToken: cancellationToken);

    // Chỉ mở nhà cung cấp đã khai báo trong cấu hình Auth:OAuthProviders
    private static string[] EnabledProviders(IConfiguration configuration) =>
        (configuration.GetSection("Auth:OAuthProviders").Get<string[]>() ?? [])
            .Where(value => value is "google" or "apple").Distinct().ToArray();

    [HttpGet("oauth/providers")]
    public IActionResult Providers([FromServices] IConfiguration configuration) =>
        Ok(EnabledProviders(configuration));

    [HttpGet("oauth/{provider}")]
    public IActionResult OAuth(
        string provider,
        [FromQuery, Required, RegularExpression("^[A-Za-z0-9_-]{43}$")] string challenge,
        [FromQuery, Required, Url, StringLength(500)] string redirectTo,
        [FromServices] IConfiguration configuration,
        [FromServices] Microsoft.Extensions.Options.IOptions<Microsoft.AspNetCore.Cors.Infrastructure.CorsOptions> cors)
    {
        if (!EnabledProviders(configuration).Contains(provider))
        {
            return Problem(statusCode: StatusCodes.Status404NotFound,
                title: "Phương thức đăng nhập này chưa được bật.");
        }

        var policy = cors.Value.GetPolicy(cors.Value.DefaultPolicyName);
        if (!Uri.TryCreate(redirectTo, UriKind.Absolute, out var callback) ||
            callback.UserInfo.Length != 0 || callback.Fragment.Length != 0 ||
            !callback.AbsolutePath.EndsWith("/profile.html", StringComparison.Ordinal) ||
            (callback.Scheme != Uri.UriSchemeHttps && !(callback.IsLoopback && callback.Scheme == Uri.UriSchemeHttp)) ||
            policy?.IsOriginAllowed(callback.GetLeftPart(UriPartial.Authority)) != true)
        {
            return BadRequest();
        }
        return Ok(new { url = auth.AuthorizeUrl(provider, redirectTo, challenge) });
    }

    [HttpPost("oauth/exchange")]
    public Task<IActionResult> OAuthExchange(
        OAuthCode request,
        CancellationToken cancellationToken) =>
        ForwardAsync(
            "token?grant_type=pkce",
            new { auth_code = request.Code, code_verifier = request.Verifier },
            readSession: true,
            cancellationToken: cancellationToken);

    [HttpPost("refresh")]
    public Task<IActionResult> Refresh(
        RefreshRequest request,
        CancellationToken cancellationToken) =>
        ForwardAsync(
            "token?grant_type=refresh_token",
            new { refresh_token = request.RefreshToken },
            readSession: true,
            cancellationToken: cancellationToken);

    [Authorize]
    [HttpPost("logout")]
    public Task<IActionResult> Logout(
        CancellationToken cancellationToken) =>
        ForwardAsync(
            "logout?scope=local",
            null,
            accessToken: AccessToken(),
            cancellationToken: cancellationToken);

    [Authorize]
    [HttpGet("me")]
    public IActionResult Me() => Ok(CurrentProfile());

    [Authorize]
    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile(
        ProfileUpdate request,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(request.AvatarUrl) &&
            (!Uri.TryCreate(request.AvatarUrl, UriKind.Absolute, out var avatarUri) ||
             avatarUri.Scheme != Uri.UriSchemeHttps))
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest,
                title: "Liên kết ảnh đại diện phải là URL HTTPS hợp lệ.");
        }

        var profile = await profiles.UpdateAsync(
            CurrentProfile().Id,
            request.FullName.Trim(),
            request.Phone?.Trim(),
            request.AvatarUrl?.Trim(),
            cancellationToken);

        return profile is null ? Forbid() : Ok(profile);
    }

    // ĐỔI MẬT KHẨU
    [Authorize]
    [HttpPut("password")]
    public async Task<IActionResult> ChangePassword(
        PasswordUpdate request,
        CancellationToken cancellationToken)
    {
        // Lấy email từ JWT của người dùng
        var email = User.FindFirst("email")?.Value
            ?? User.FindFirst(
                System.Security.Claims.ClaimTypes.Email)?.Value;

        if (string.IsNullOrWhiteSpace(email))
        {
            return Unauthorized(new
            {
                message = "Không xác định được email tài khoản."
            });
        }

        // Xác minh mật khẩu hiện tại
        var (verifyStatus, _) = await auth.SendAsync(
            "token?grant_type=password",
            new
            {
                email,
                password = request.CurrentPassword
            },
            accessToken: null,
            readSession: false,
            cancellationToken: cancellationToken);

        if (verifyStatus == 400 || verifyStatus == 401)
        {
            return Unauthorized(new
            {
                message = "Mật khẩu hiện tại không chính xác."
            });
        }

        if (verifyStatus >= 400)
        {
            return Problem(
                statusCode: verifyStatus,
                title: "Không thể xác minh mật khẩu hiện tại.");
        }

        // Nếu mật khẩu cũ chính xác, cập nhật mật khẩu mới
        var (updateStatus, _) = await auth.SendAsync(
            "user",
            new
            {
                password = request.NewPassword
            },
            accessToken: AccessToken(),
            readSession: false,
            cancellationToken: cancellationToken);

        if (updateStatus >= 400)
        {
            return Problem(
                statusCode: updateStatus,
                title: "Không thể cập nhật mật khẩu mới.");
        }

        return Ok(new
        {
            message = "Đã cập nhật mật khẩu thành công."
        });
    }

    [HttpPost("resend")]
    public async Task<IActionResult> Resend(RecoveryRequest request, CancellationToken token)
    {
        var (status, _) = await auth.SendAsync("resend",
            new { type = "signup", email = request.Email.Trim() }, null, false, token);
        if (status == 429 || status >= 500)
            return Problem(statusCode: status, title: "Chưa thể gửi lại email. Vui lòng thử lại sau.");
        return Accepted();
    }

    [HttpPost("recover")]
    public async Task<IActionResult> Recover(RecoveryRequest request, CancellationToken cancellationToken)
    {
        var (status, _) = await auth.SendAsync("recover", new { email = request.Email.Trim() },
            null, false, cancellationToken);
        if (status == 429 || status >= 500)
            return Problem(statusCode: status, title: "Chưa gửi được email. Vui lòng thử lại sau.");
        return Accepted();
    }

    public sealed record VerifyLink([Required, RegularExpression("^[a-zA-Z0-9_-]{32,256}$")] string TokenHash);
    public sealed record ResetLink([Required, RegularExpression("^[a-zA-Z0-9_-]{32,256}$")] string TokenHash,
        [Required, StringLength(256, MinimumLength = 8)] string NewPassword);

    [HttpPost("verify-email")]
    public Task<IActionResult> VerifyEmail(VerifyLink request, CancellationToken token) =>
        ConsumeAsync(request.TokenHash, null, token);

    [HttpPost("reset-password")]
    public Task<IActionResult> ResetPassword(ResetLink request, CancellationToken token) =>
        ConsumeAsync(request.TokenHash, request.NewPassword, token);

    private async Task<IActionResult> ConsumeAsync(string hash, string? password, CancellationToken token)
    {
        // Supabase owns token issuance, expiry and atomic one-time consumption.
        var (status, session) = await auth.SendAsync("verify",
            new { type = password is null ? "signup" : "recovery", token_hash = hash }, null, true, token);
        if (status >= 500 || status == 429)
            return Problem(statusCode: status, title: "Dịch vụ xác thực đang bận. Vui lòng thử lại sau.");
        if (status != 200 || session is null || !session.Value.TryGetProperty("access_token", out var value)
            || string.IsNullOrWhiteSpace(value.GetString()))
            return Problem(statusCode: 400, title: "Liên kết không hợp lệ, đã dùng hoặc đã hết hạn.");
        var access = value.GetString();
        try
        {
            if (password is not null)
            {
                var updated = await auth.SendAsync("user", new { password }, access, false, token);
                if (updated.Status >= 400)
                    return Problem(statusCode: 400, title: "Không đổi được mật khẩu. Hãy yêu cầu liên kết mới và chọn mật khẩu khác.");
            }
            return NoContent();
        }
        finally
        {
            // No access or refresh token is returned to the browser.
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            try { await auth.SendAsync(password is null ? "logout?scope=local" : "logout?scope=global", null, access, false, timeout.Token); }
            catch (OperationCanceledException) { }
        }
    }

    private async Task<IActionResult> ForwardAsync(
        string path,
        object? body,
        bool readSession = false,
        string? accessToken = null,
        CancellationToken cancellationToken = default)
    {
        var (status, session) = await auth.SendAsync(
            path,
            body,
            accessToken,
            readSession,
            cancellationToken);

        if (status >= 400)
        {
            return Problem(
                statusCode: status,
                title: status switch
                {
                    504 => "Dịch vụ đăng nhập phản hồi chậm. Vui lòng thử lại.",
                    502 => "Chưa thể kết nối dịch vụ đăng nhập. Vui lòng thử lại.",
                    _ => "Supabase Auth rejected the request."
                });
        }

        return session is null
            ? StatusCode(status)
            : StatusCode(status, session.Value);
    }

    private UserProfile CurrentProfile() =>
        (UserProfile)HttpContext.Items[typeof(UserProfile)]!;

    private string? AccessToken() =>
        AuthenticationHeaderValue.Parse(
            Request.Headers.Authorization!).Parameter;

    public sealed record Credentials(
        [Required, EmailAddress, StringLength(254)] string Email,
        [Required, StringLength(256)] string Password);

    public sealed record RegisterRequest(
        [Required, EmailAddress, StringLength(254)] string Email,
        [Required, StringLength(256, MinimumLength = 8)] string Password,
        [Required, StringLength(120)] string FullName);

    public sealed record OAuthCode(
        [Required, StringLength(512)] string Code,
        [Required, StringLength(128, MinimumLength = 43)] string Verifier);

    public sealed record RefreshRequest(
        [Required, StringLength(4096)] string RefreshToken);

    public sealed record ProfileUpdate(
        [Required, StringLength(120)] string FullName,
        [Phone, StringLength(30)] string? Phone,
        [Url, StringLength(500)] string? AvatarUrl);

    public sealed record PasswordUpdate(
        [Required, StringLength(256)] string CurrentPassword,
        [Required, StringLength(256, MinimumLength = 8)] string NewPassword);

    public sealed record RecoveryRequest(
        [Required, EmailAddress, StringLength(254)] string Email);

    public sealed record RegistrationEmail(
        [Required, EmailAddress, StringLength(254)] string Email);

    public sealed record RegistrationConfirmation(
        [Required, RegularExpression("^[A-Za-z0-9_-]{43}$")] string ChallengeId,
        [StringLength(4096)] string? RefreshToken,
        [Range(60, 86400)] int ExpiresIn);

    public sealed record RegistrationLinkVerification(
        [Required, RegularExpression("^[A-Za-z0-9_-]{43}$")] string ChallengeId,
        [Required, RegularExpression("^[A-Za-z0-9_-]{32,256}$")] string TokenHash,
        [Required, RegularExpression("^(email|signup|magiclink)$")] string Type);

    public sealed record CompleteRegistrationRequest(
        [Required, RegularExpression("^[A-Za-z0-9_-]{43}$")] string ChallengeId,
        [Required, StringLength(120)] string FullName,
        [Required, StringLength(256, MinimumLength = 8)] string Password);
}
