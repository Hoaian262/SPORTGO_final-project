using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Npgsql;
using SportGo.Api.DTOs;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "host")]
[Route("api/host/vouchers")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class HostVouchersController(VoucherRepository vouchers) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1) =>
        Ok(await vouchers.ListAsync(Profile.Id, page, cancellationToken));

    [HttpPost]
    public Task<IActionResult> Create(VoucherRequest request, CancellationToken cancellationToken) =>
        VoucherResponse.CreateAsync(this, vouchers, Profile.Id, hostOnly: true, request, cancellationToken);

    [HttpPut("{id:guid}/active")]
    public async Task<IActionResult> Update(Guid id, VoucherState request, CancellationToken cancellationToken) =>
        await vouchers.SetActiveAsync(Profile.Id, id, request.Active!.Value, cancellationToken)
            ? NoContent() : NotFound();

    private UserProfile Profile => (UserProfile)HttpContext.Items[typeof(UserProfile)]!;
}

[ApiController]
[Authorize(Policy = "admin")]
[Route("api/admin/vouchers")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AdminVouchersController(VoucherRepository vouchers) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken,
        [Range(1, 100000)] int page = 1) =>
        Ok(await vouchers.ListAsync(null, page, cancellationToken));

    [HttpPost]
    public Task<IActionResult> Create(VoucherRequest request, CancellationToken cancellationToken) =>
        VoucherResponse.CreateAsync(this, vouchers, Profile.Id, hostOnly: false, request, cancellationToken);

    [HttpPut("{id:guid}/active")]
    public async Task<IActionResult> Update(Guid id, VoucherState request, CancellationToken cancellationToken) =>
        await vouchers.SetActiveAsync(null, id, request.Active!.Value, cancellationToken)
            ? NoContent() : NotFound();

    private UserProfile Profile => (UserProfile)HttpContext.Items[typeof(UserProfile)]!;
}

public sealed record VoucherState([Required] bool? Active);

internal static class VoucherResponse
{
    public static async Task<IActionResult> CreateAsync(ControllerBase controller, VoucherRepository repository,
        Guid actor, bool hostOnly, VoucherRequest request, CancellationToken cancellationToken)
    {
        if (request.ExpiresAt <= request.StartsAt || request.ExpiresAt <= DateTimeOffset.UtcNow ||
            (request.DiscountType == "percentage" && request.DiscountValue > 100) ||
            (hostOnly && request.VenueId is null))
        {
            return controller.Problem(statusCode: 400, title: "Invalid voucher terms.");
        }

        try
        {
            var id = await repository.CreateAsync(actor, hostOnly, request, cancellationToken);
            return id is null ? controller.NotFound() : controller.StatusCode(201, new { id });
        }
        catch (PostgresException error) when (error.SqlState == PostgresErrorCodes.UniqueViolation)
        {
            return controller.Problem(statusCode: 409, title: "Voucher code already exists.");
        }
    }
}
