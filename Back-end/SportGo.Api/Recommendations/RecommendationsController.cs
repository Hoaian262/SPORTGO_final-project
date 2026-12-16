using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Data;
using SportGo.Api.Repositories;

namespace SportGo.Api.Recommendations;

[ApiController]
[Route("api/recommendations")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class RecommendationsController(DbConnectionFactory database) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken token)
    {
        if (Request.Headers.ContainsKey("Authorization") && User.Identity?.IsAuthenticated != true)
            return Unauthorized();

        Guid? customerId = HttpContext.Items[typeof(UserProfile)] is UserProfile { Role: "customer" } customer
            ? customer.Id : null;
        await using var connection = await database.CreateConnectionAsync(token);
        var result = await RecommendationRepository.GetAsync(connection, customerId, token);
        return Ok(new { result.Items, result.Total });
    }
}
