using Dapper;
using Microsoft.AspNetCore.Mvc;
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
        try
        {
            await using var connection =
                await _db.CreateConnectionAsync(cancellationToken);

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
            _logger.LogError("Database health check failed ({ErrorType}, {CauseType})",
                ex.GetType().Name, ex.InnerException?.GetType().Name);

            return StatusCode(503, new
            {
                success = false,
                status = "disconnected",
                message = "Database connection failed"
            });
        }
    }
}
