using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SportGo.Api.Repositories;

namespace SportGo.Api.Controllers;

[ApiController]
[Authorize(Policy = "customer")]
[Route("api/customer")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class CustomerController(CustomerRepository customer) : ControllerBase
{
    [HttpGet("wishlist")]
    public async Task<IActionResult> Wishlist(CancellationToken cancellationToken) =>
        Ok(await customer.WishlistAsync(CustomerId, cancellationToken));

    [HttpPut("wishlist/{venueId:guid}")]
    public async Task<IActionResult> SaveVenue(Guid venueId, CancellationToken cancellationToken) =>
        await customer.SaveVenueAsync(CustomerId, venueId, cancellationToken) ? NoContent() : NotFound();

    [HttpDelete("wishlist/{venueId:guid}")]
    public async Task<IActionResult> RemoveVenue(Guid venueId, CancellationToken cancellationToken)
    {
        await customer.RemoveVenueAsync(CustomerId, venueId, cancellationToken);
        return NoContent();
    }

    [HttpPost("reviews/{bookingId:guid}")]
    public async Task<IActionResult> Review(Guid bookingId, BookingReviewRequest request,
        CancellationToken cancellationToken)
    {
        var reviewId = await customer.CreateReviewAsync(CustomerId, bookingId, request.Rating,
            request.Comment?.Trim(), cancellationToken);
        return reviewId is null
            ? Problem(statusCode: 409, title: "A completed booking without an existing review is required.")
            : StatusCode(201, new { id = reviewId });
    }

    private Guid CustomerId => ((UserProfile)HttpContext.Items[typeof(UserProfile)]!).Id;

    public sealed record BookingReviewRequest([Range(1, 5)] int Rating, [StringLength(2000)] string? Comment);
}
