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
public sealed class AuthController(SupabaseAuthService auth, ProfileRepository profiles) : ControllerBase
{
    [HttpPost("register")]
    public Task<IActionResult> Register(RegisterRequest request, CancellationToken cancellationToken) =>
        ForwardAsync("signup", new { email = request.Email, password = request.Password,
                data = new { full_name = request.FullName.Trim() } },
            readSession: true, cancellationToken: cancellationToken);

    [HttpPost("login")]
    public Task<IActionResult> Login(Credentials request, CancellationToken cancellationToken) =>
        ForwardAsync("token?grant_type=password", new { email = request.Email, password = request.Password },
            readSession: true, cancellationToken: cancellationToken);

    [HttpPost("refresh")]
    public Task<IActionResult> Refresh(RefreshRequest request, CancellationToken cancellationToken) =>
        ForwardAsync("token?grant_type=refresh_token", new { refresh_token = request.RefreshToken },
            readSession: true, cancellationToken: cancellationToken);

    [Authorize]
    [HttpPost("logout")]
    public Task<IActionResult> Logout(CancellationToken cancellationToken) =>
        ForwardAsync("logout?scope=local", null, accessToken: AccessToken(),
            cancellationToken: cancellationToken);

    [Authorize]
    [HttpGet("me")]
    public IActionResult Me() => Ok(CurrentProfile());

    [Authorize]
    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile(ProfileUpdate request,
        CancellationToken cancellationToken)
    {
        var profile = await profiles.UpdateAsync(CurrentProfile().Id, request.FullName.Trim(),
            request.Phone?.Trim(), cancellationToken);
        return profile is null ? Forbid() : Ok(profile);
    }

    [Authorize]
    [HttpPut("password")]
    public Task<IActionResult> ChangePassword(PasswordUpdate request,
        CancellationToken cancellationToken) =>
        ForwardAsync("user", new { password = request.Password }, accessToken: AccessToken(),
            cancellationToken: cancellationToken);

    [HttpPost("recover")]
    public Task<IActionResult> Recover(RecoveryRequest request, CancellationToken cancellationToken) =>
        ForwardAsync("recover", new { email = request.Email }, cancellationToken: cancellationToken);

    private async Task<IActionResult> ForwardAsync(string path, object? body, bool readSession = false,
        string? accessToken = null, CancellationToken cancellationToken = default)
    {
        var (status, session) = await auth.SendAsync(path, body, accessToken, readSession, cancellationToken);
        if (status >= 400)
        {
            return Problem(statusCode: status, title: "Supabase Auth rejected the request.");
        }
        return session is null ? StatusCode(status) : StatusCode(status, session.Value);
    }

    private UserProfile CurrentProfile() => (UserProfile)HttpContext.Items[typeof(UserProfile)]!;

    private string? AccessToken() => AuthenticationHeaderValue.Parse(Request.Headers.Authorization!).Parameter;

    public sealed record Credentials(
        [Required, EmailAddress, StringLength(254)] string Email,
        [Required, StringLength(256)] string Password);
    public sealed record RegisterRequest(
        [Required, EmailAddress, StringLength(254)] string Email,
        [Required, StringLength(256, MinimumLength = 8)] string Password,
        [Required, StringLength(120)] string FullName);
    public sealed record RefreshRequest([Required, StringLength(4096)] string RefreshToken);
    public sealed record ProfileUpdate(
        [Required, StringLength(120)] string FullName,
        [Phone, StringLength(30)] string? Phone);
    public sealed record PasswordUpdate([Required, StringLength(256, MinimumLength = 8)] string Password);
    public sealed record RecoveryRequest([Required, EmailAddress, StringLength(254)] string Email);
}
