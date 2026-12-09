using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record UserProfile(Guid Id, string? FullName, string? Phone, string? AvatarUrl,
    string Role, bool IsActive);

public sealed class ProfileRepository(DbConnectionFactory database)
{
    private const string Columns = """
        id, full_name AS FullName, phone, avatar_url AS AvatarUrl, role::text AS Role,
        is_active AS IsActive
        """;

    public async Task<UserProfile?> FindAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<UserProfile>(new CommandDefinition(
            $"SELECT {Columns} FROM public.profiles WHERE id = @id", new { id },
            cancellationToken: cancellationToken));
    }

    public async Task<UserProfile?> UpdateAsync(Guid id, string fullName, string? phone,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<UserProfile>(new CommandDefinition(
            $"""
             UPDATE public.profiles SET full_name = @fullName, phone = @phone
             WHERE id = @id AND is_active
             RETURNING {Columns}
             """, new { id, fullName, phone }, cancellationToken: cancellationToken));
    }
}
