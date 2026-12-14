using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;
using SportGo.Api.Data;
using SportGo.Api.Repositories;
using SportGo.Api.Services;

namespace SportGo.Api.Configurations;

internal static class SupabaseAuthentication
{
    private static readonly string[] Roles = ["customer", "host", "admin"];

    public static void AddSupabaseAuthentication(this WebApplicationBuilder builder)
    {
        var localPath = Path.GetFullPath("../.env", builder.Environment.ContentRootPath);
        string? Local(string key) => builder.Environment.IsDevelopment()
            ? DatabaseConfiguration.ReadLocalSetting(localPath, key)
            : null;

        var url = builder.Configuration["Supabase:Url"] ?? Local("SUPABASE_URL");
        var docker = builder.Environment.IsDevelopment() &&
            builder.Configuration.GetValue<bool>("SportGo:DockerDevelopment") && url == "http://auth:9999";
        if (!Uri.TryCreate(url, UriKind.Absolute, out var projectUrl) ||
            (!docker && projectUrl.Scheme != Uri.UriSchemeHttps) ||
            projectUrl.AbsolutePath != "/" || projectUrl.UserInfo.Length != 0 ||
            projectUrl.Query.Length != 0 || projectUrl.Fragment.Length != 0)
        {
            throw new InvalidOperationException("Configure a valid HTTPS Supabase:Url.");
        }

        var issuer = projectUrl.GetLeftPart(UriPartial.Authority) + (docker ? "" : "/auth/v1");
        var key = builder.Configuration["Supabase:PublishableKey"] ?? Local("SUPABASE_PUBLISHABLE_KEY");
        var serviceRoleKey = builder.Configuration["Supabase:ServiceRoleKey"] ??
            Environment.GetEnvironmentVariable("SUPABASE_SERVICE_ROLE_KEY") ?? Local("SUPABASE_SERVICE_ROLE_KEY");
        if (builder.Environment.IsProduction() && string.IsNullOrWhiteSpace(key))
        {
            throw new InvalidOperationException("Configure Supabase:PublishableKey for Production.");
        }

        builder.Services.AddScoped<ProfileRepository>();
        builder.Services.AddHttpClient<SupabaseAdminUsersService>(client =>
        {
            client.BaseAddress = new Uri(issuer + "/admin/users/");
            client.Timeout = TimeSpan.FromSeconds(10);
            if (!string.IsNullOrWhiteSpace(serviceRoleKey))
            {
                client.DefaultRequestHeaders.Add("apikey", serviceRoleKey);
                client.DefaultRequestHeaders.Authorization =
                    new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", serviceRoleKey);
            }
        }).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });

        builder.Services.AddSingleton(new SupabaseAdminUsersConfiguration(
            !string.IsNullOrWhiteSpace(serviceRoleKey)));
        builder.Services.AddHttpClient<SupabaseAuthService>(client =>
        {
            client.BaseAddress = new Uri(issuer + "/");
            client.Timeout = TimeSpan.FromSeconds(30);
            if (!string.IsNullOrWhiteSpace(key))
            {
                client.DefaultRequestHeaders.Add("apikey", key);
            }
        }).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false });

        builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.MapInboundClaims = false;
                options.IncludeErrorDetails = false;
                if (!docker)
                    options.ConfigurationManager = new ConfigurationManager<OpenIdConnectConfiguration>(
                    issuer + "/.well-known/jwks.json", new JwksRetriever(issuer),
                    new HttpDocumentRetriever { RequireHttps = true });
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = docker ? "http://localhost:18080" : issuer,
                    ValidAudience = "authenticated",
                    ValidAlgorithms = [docker ? SecurityAlgorithms.HmacSha256 : SecurityAlgorithms.EcdsaSha256],
                    IssuerSigningKey = docker ? new SymmetricSecurityKey(System.Text.Encoding.UTF8.GetBytes(
                        builder.Configuration["Supabase:LocalKey"] ?? throw new InvalidOperationException("Local key missing"))) : null,
                    ValidateIssuerSigningKey = true,
                    ValidateIssuer = true,
                    ValidateAudience = true,
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30)
                };
                options.Events = new JwtBearerEvents { OnTokenValidated = ValidateProfileAsync };
            });
        builder.Services.AddAuthorization(options =>
        {
            foreach (var role in Roles)
            {
                options.AddPolicy(role, policy => policy.RequireAuthenticatedUser().RequireRole(role));
            }
        });
    }

    private static async Task ValidateProfileAsync(TokenValidatedContext context)
    {
        if (context.Principal?.Identity is not ClaimsIdentity identity ||
            !Guid.TryParse(identity.FindFirst("sub")?.Value, out var id))
        {
            context.Fail("User identity is missing.");
            return;
        }

        var profiles = context.HttpContext.RequestServices.GetRequiredService<ProfileRepository>();
        var profile = await profiles.FindAsync(id, context.HttpContext.RequestAborted);
        if (profile is null || !profile.IsActive || !Roles.Contains(profile.Role))
        {
            context.Fail("User profile is unavailable.");
            return;
        }

        // Only the server-owned profile may grant application roles.
        foreach (var claim in identity.FindAll(identity.RoleClaimType).ToArray())
        {
            identity.RemoveClaim(claim);
        }
        identity.AddClaim(new Claim(identity.RoleClaimType, profile.Role));
        context.HttpContext.Items[typeof(UserProfile)] = profile;
    }

    private sealed class JwksRetriever(string issuer) :
        IConfigurationRetriever<OpenIdConnectConfiguration>
    {
        public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(string address,
            IDocumentRetriever retriever, CancellationToken cancellationToken)
        {
            var document = await retriever.GetDocumentAsync(address, cancellationToken);
            var configuration = new OpenIdConnectConfiguration { Issuer = issuer };
            foreach (var key in new JsonWebKeySet(document).GetSigningKeys())
            {
                configuration.SigningKeys.Add(key);
            }
            return configuration;
        }
    }
}
