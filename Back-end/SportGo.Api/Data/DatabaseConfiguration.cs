using Npgsql;

namespace SportGo.Api.Data;

internal static class DatabaseConfiguration
{
    private const string CertificatePath = "certs/prod-ca-2021.crt";

    public static NpgsqlDataSource CreateDataSource(
        IConfiguration configuration, IWebHostEnvironment environment)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");
        var databaseUrl = configuration["DATABASE_URL"];
        var backendRoot = Directory.GetParent(environment.ContentRootPath)?.FullName;

        // The local dotenv file is the source of truth for legacy development settings.
        // An explicitly supplied environment connection string takes precedence.
        var explicitConnection = Environment.GetEnvironmentVariable(
            "ConnectionStrings__DefaultConnection");
        if (environment.IsDevelopment() && backendRoot is not null &&
            string.IsNullOrWhiteSpace(explicitConnection) &&
            string.IsNullOrWhiteSpace(databaseUrl))
        {
            databaseUrl = ReadLocalSetting(Path.Combine(backendRoot, ".env"), "DATABASE_URL");
        }

        NpgsqlConnectionStringBuilder settings;
        try
        {
            if (!string.IsNullOrWhiteSpace(databaseUrl) &&
                string.IsNullOrWhiteSpace(explicitConnection))
            {
                settings = ParseDatabaseUrl(databaseUrl);
            }
            else
            {
                settings = new NpgsqlConnectionStringBuilder(
                    explicitConnection ?? connectionString ??
                    throw new InvalidOperationException("Database configuration is missing."));
            }
        }
        catch (Exception ex) when (ex is ArgumentException or FormatException)
        {
            throw new InvalidOperationException("Database connection configuration is invalid.");
        }

        if (environment.IsDevelopment() && configuration.GetValue<bool>("SportGo:DockerDevelopment"))
        {
            if (settings.Host != "db" || settings.Database != "sportgo")
                throw new InvalidOperationException("Docker development requires the local database.");
            return NpgsqlDataSource.Create(settings.ConnectionString);
        }
        settings.SslMode = SslMode.VerifyFull;
        settings.GssEncryptionMode = GssEncryptionMode.Disable;
        var certificate = configuration["Database:RootCertificate"] ?? settings.RootCertificate;
        var packagedCertificate = Path.Combine(AppContext.BaseDirectory, CertificatePath);
        settings.RootCertificate = string.IsNullOrWhiteSpace(certificate)
            ? packagedCertificate
            : Path.GetFullPath(certificate, environment.ContentRootPath);

        if (!File.Exists(settings.RootCertificate))
        {
            throw new InvalidOperationException("Database root certificate file is missing.");
        }

        return NpgsqlDataSource.Create(settings.ConnectionString);
    }

    internal static string? ReadLocalSetting(string path, string key)
    {
        if (!File.Exists(path))
        {
            return null;
        }

        foreach (var line in File.ReadLines(path))
        {
            var separator = line.IndexOf('=');
            if (separator < 0 || line[..separator].Trim() != key)
            {
                continue;
            }

            var value = line[(separator + 1)..].Trim();
            if (value.Length >= 2 && value[0] is ('\'' or '"') && value[^1] == value[0])
            {
                return value[1..^1];
            }

            return value;
        }

        return null;
    }

    private static NpgsqlConnectionStringBuilder ParseDatabaseUrl(string value)
    {
        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) ||
            uri.Scheme is not ("postgres" or "postgresql") ||
            string.IsNullOrEmpty(uri.Host) || uri.Fragment.Length != 0 ||
            uri.AbsolutePath.Length <= 1)
        {
            throw new FormatException();
        }

        var separator = uri.UserInfo.IndexOf(':');
        if (separator <= 0)
        {
            throw new FormatException();
        }

        return new NpgsqlConnectionStringBuilder
        {
            Host = uri.IdnHost,
            Port = uri.IsDefaultPort ? 5432 : uri.Port,
            Database = Uri.UnescapeDataString(uri.AbsolutePath[1..]),
            Username = Uri.UnescapeDataString(uri.UserInfo[..separator]),
            Password = Uri.UnescapeDataString(uri.UserInfo[(separator + 1)..])
        };
    }
}
