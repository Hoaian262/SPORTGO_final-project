using System.Text.Json;
using SportGo.Api.Repositories;

namespace SportGo.Api.Services;

public sealed class BookingService(BookingRepository bookings)
{
    public Task<JsonElement?> CreateAsync(Guid customerId, Guid venueId, Guid[] slots, string name,
        string phone, string? email, string? note, CancellationToken cancellationToken) =>
        bookings.CreateAsync(customerId, venueId, slots, name.Trim(), phone.Trim(),
            email?.Trim(), note?.Trim(), cancellationToken);

    public Task<JsonElement?> CheckoutAsync(Guid customerId, Guid id,
        IEnumerable<(Guid Id, int Quantity)> services, string? voucher, CancellationToken cancellationToken)
    {
        var serviceJson = JsonSerializer.Serialize(
            services.Select(service => new { service_id = service.Id, quantity = service.Quantity }));
        return bookings.CheckoutAsync(customerId, id, serviceJson,
            string.IsNullOrWhiteSpace(voucher) ? null : voucher.Trim(), cancellationToken);
    }
}
