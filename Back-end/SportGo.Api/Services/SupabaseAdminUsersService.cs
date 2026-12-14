using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace SportGo.Api.Services;

public sealed record SupabaseAdminUsersConfiguration(bool IsConfigured);

public sealed class SupabaseAdminUsersService(
    HttpClient client,
    SupabaseAdminUsersConfiguration configuration)
{
    public bool IsConfigured => configuration.IsConfigured;

    public async Task<(HttpStatusCode Status, Guid? Id)> CreateAsync(
        string email, string password, string fullName, CancellationToken cancellationToken)
    {
        using var response = await client.PostAsJsonAsync("", new
        {
            email,
            password,
            email_confirm = true,
            user_metadata = new { full_name = fullName }
        }, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            return (response.StatusCode, null);
        }

        using var document = await JsonDocument.ParseAsync(
            await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
        return (response.StatusCode, document.RootElement.TryGetProperty("id", out var id) &&
            id.TryGetGuid(out var userId) ? userId : null);
    }

    public async Task<HttpStatusCode> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        using var response = await client.DeleteAsync(Uri.EscapeDataString(id.ToString()), cancellationToken);
        return response.StatusCode;
    }
}
