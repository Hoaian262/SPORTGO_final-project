using System.Collections.Concurrent;
using System.Security.Cryptography;
using Microsoft.Extensions.Caching.Memory;

namespace SportGo.Api.Services;

public sealed record RegistrationFlowStatus(string State, string Email, string? Message = null);

public sealed class RegistrationFlowStore(IMemoryCache cache)
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(60);

    public string Create(string email)
    {
        var id = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        cache.Set(Key(id), new PendingRegistration(email), Lifetime);
        return id;
    }

    public PendingRegistration? Find(string id) => cache.TryGetValue(Key(id), out PendingRegistration? flow)
        ? flow : null;

    public bool MarkVerified(string id, string email, string accessToken, string? refreshToken,
        int expiresIn, Guid userId)
    {
        var flow = Find(id);
        if (flow is null) return false;
        lock (flow.Gate)
        {
            if (!string.Equals(flow.Email, email, StringComparison.OrdinalIgnoreCase)) return false;
            if (flow.State == "verified") return flow.UserId == userId;
            if (flow.State != "pending") return false;
            flow.AccessToken = accessToken;
            flow.RefreshToken = refreshToken;
            flow.ExpiresIn = expiresIn;
            flow.UserId = userId;
            flow.State = "verified";
            return true;
        }
    }

    public void Fail(string id, string message)
    {
        var flow = Find(id);
        if (flow is null) return;
        lock (flow.Gate)
        {
            flow.State = "failed";
            flow.Message = message;
        }
    }

    public RegistrationFlowStatus? Status(string id)
    {
        var flow = Find(id);
        if (flow is null) return null;
        lock (flow.Gate) return new(flow.State, flow.Email, flow.Message);
    }

    public bool TryBeginCompletion(string id, out PendingRegistration? flow)
    {
        flow = Find(id);
        if (flow is null) return false;
        lock (flow.Gate)
        {
            if (flow.State != "verified") return false;
            flow.State = "completing";
            return true;
        }
    }

    public void RetryCompletion(string id)
    {
        var flow = Find(id);
        if (flow is null) return;
        lock (flow.Gate)
        {
            if (flow.State == "completing") flow.State = "verified";
        }
    }

    public void Remove(string id) => cache.Remove(Key(id));

    private static string Key(string id) => "registration-flow:" + id;

    public sealed class PendingRegistration(string email)
    {
        public object Gate { get; } = new();
        public string Email { get; } = email;
        public string State { get; set; } = "pending";
        public string? Message { get; set; }
        public string? AccessToken { get; set; }
        public string? RefreshToken { get; set; }
        public int ExpiresIn { get; set; }
        public Guid UserId { get; set; }
    }
}
