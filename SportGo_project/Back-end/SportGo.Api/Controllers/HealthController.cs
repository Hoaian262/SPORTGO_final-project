using System.Net.Sockets;
using System.Security.Authentication;
using Dapper;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using SportGo.Api.Data;

namespace SportGo.Api.Controllers;

[ApiController]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/health")]
public class HealthController : ControllerBase
{
    private readonly DbConnectionFactory _db;
    private readonly ILogger<HealthController> _logger;

    public HealthController(
        DbConnectionFactory db,
        ILogger<HealthController> logger)
    {
        _db = db;
        _logger = logger;
    }

    [HttpGet]
    public IActionResult GetHealth()
    {
        return Ok(new
        {
            success = true,
            application = "SportGo API",
            framework = ".NET 10",
            status = "healthy",
            timestamp = DateTimeOffset.UtcNow
        });
    }

    [HttpGet("database")]
    public async Task<IActionResult> GetDatabaseHealth(
        CancellationToken cancellationToken)
    {
        var stage = "Connect";
        try
        {
            await using var connection =
                await _db.CreateConnectionAsync(cancellationToken);

            stage = "Query";
            var totalTables = await connection.ExecuteScalarAsync<int>(
                new CommandDefinition(
                    """
                    SELECT COUNT(*)::int
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                      AND table_type = 'BASE TABLE'
                    """,
                    cancellationToken: cancellationToken
                )
            );

            return Ok(new
            {
                success = true,
                database = "Supabase PostgreSQL",
                status = "connected",
                totalTables,
                timestamp = DateTimeOffset.UtcNow
            });
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            SocketException? socket = null;
            PostgresException? postgres = null;
            var tlsFailure = false;
            for (Exception? cause = ex; cause is not null; cause = cause.InnerException)
            {
                socket ??= cause as SocketException;
                postgres ??= cause as PostgresException;
                tlsFailure |= cause is AuthenticationException;
            }

            var category = (stage, tlsFailure, postgres?.SqlState, socket?.SocketErrorCode) switch
            {
                ("Query", _, _, _) => "Query",
                (_, true, _, _) => "TLS",
                (_, _, "28P01" or "28000", _) => "Authentication",
                (_, _, _, SocketError.HostNotFound or SocketError.NoData or SocketError.TryAgain) => "DNS",
                (_, _, _, not null) => "SocketTransport",
                _ => "Connection"
            };
            _logger.LogError(
                "Database health check failed at {Stage} ({Category}). Error={ErrorType} Cause={CauseType} Socket={SocketErrorCode} SqlState={SqlState}",
                stage, category, ex.GetType().Name, ex.InnerException?.GetType().Name,
                socket?.SocketErrorCode, postgres?.SqlState);

            return StatusCode(503, new
            {
                success = false,
                status = "disconnected",
                message = "Database connection failed"
            });
        }
    }
}
