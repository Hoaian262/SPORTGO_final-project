using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;

namespace SportGo.Api.Services;

public sealed class SupabaseAuthService(HttpClient client)
{
    // Địa chỉ trình duyệt mở để đăng nhập bằng Google/Apple (luồng PKCE)
    public string AuthorizeUrl(string provider, string redirectTo, string codeChallenge) =>
        new Uri(client.BaseAddress!, "authorize?provider=" + Uri.EscapeDataString(provider) +
            "&redirect_to=" + Uri.EscapeDataString(redirectTo) +
            "&code_challenge=" + Uri.EscapeDataString(codeChallenge) +
            "&code_challenge_method=s256").AbsoluteUri;

    public async Task<(int Status, JsonElement? Session)> SendAsync(
        string path, object? body, string? accessToken, bool readSession,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(
            path == "user" ? HttpMethod.Put : HttpMethod.Post, path);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body);
        }
        if (accessToken is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        }

        HttpResponseMessage response;
        try
        {
            response = await client.SendAsync(request, cancellationToken);
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return (504, null);
        }
        catch (HttpRequestException)
        {
            return (502, null);
        }
        using var responseScope = response;
        if (!response.IsSuccessStatusCode)
        {
            var status = response.StatusCode switch
            {
                HttpStatusCode.BadRequest or HttpStatusCode.UnprocessableEntity => 400,
                HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden => 401,
                HttpStatusCode.TooManyRequests => 429,
                _ => 502
            };
            return (status, null);
        }

        if (!readSession)
        {
            return ((int)response.StatusCode, null);
        }

        var session = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        var allowedFields = new[] { "access_token", "refresh_token", "expires_in", "token_type" };
        var fields = session.EnumerateObject()
            .Where(field => allowedFields.Contains(field.Name))
            .ToDictionary(field => field.Name, field => field.Value);
        if (fields.Count == 0)
        {
            return (202, null);
        }
        return (200, JsonSerializer.SerializeToElement(fields));
    }
}
