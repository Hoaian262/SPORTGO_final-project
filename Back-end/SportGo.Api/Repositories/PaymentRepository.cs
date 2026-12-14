using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record PendingPayment(string TransactionRef, decimal Amount, DateTime ExpiresAt);

public sealed class PaymentRepository(DbConnectionFactory database)
{
    public async Task<PendingPayment?> StartAsync(Guid bookingId, Guid customerId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var parameters = new { bookingId, customerId };
        var owned = await connection.ExecuteScalarAsync<Guid?>(new CommandDefinition("""
            SELECT id FROM public.bookings WHERE id = @bookingId AND customer_id = @customerId FOR UPDATE
            """, parameters, transaction, cancellationToken: cancellationToken));
        if (owned is null)
        {
            return null;
        }

        await connection.ExecuteAsync(new CommandDefinition("""
            SELECT s.id FROM public.court_slots s
            JOIN public.booking_items i ON i.slot_id = s.id
            WHERE i.booking_id = @bookingId ORDER BY s.id FOR UPDATE OF s
            """, parameters, transaction, cancellationToken: cancellationToken));

        var valid = await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT count(*) > 0 AND bool_and(s.status = 'held'
                AND s.held_by = b.customer_id AND s.held_until = b.expires_at
                AND s.held_until > clock_timestamp() AND s.start_at > clock_timestamp())
            FROM public.bookings b JOIN public.booking_items i ON i.booking_id = b.id
            JOIN public.court_slots s ON s.id = i.slot_id WHERE b.id = @bookingId
            """, parameters, transaction, cancellationToken: cancellationToken));
        if (!valid)
        {
            throw new InvalidPaymentHoldException();
        }

        // Read the locked rows even when the RPC reuses an earlier pending attempt.
        await connection.ExecuteAsync(new CommandDefinition("""
            SELECT public.initiate_payment(@customerId, @bookingId)
            """, parameters, transaction, cancellationToken: cancellationToken));
        var payment = await connection.QuerySingleOrDefaultAsync<PendingPayment>(new CommandDefinition("""
            SELECT p.transaction_ref AS TransactionRef, p.amount AS Amount,
                   LEAST(b.expires_at, (SELECT min(i.start_at) FROM public.booking_items i
                                        WHERE i.booking_id = b.id)) AS ExpiresAt
            FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
            WHERE b.id = @bookingId AND b.status = 'pending_payment'
              AND p.status = 'pending' AND p.provider = 'vnpay' AND p.currency = 'VND'
              AND p.amount = b.total_amount AND p.amount > 0 AND p.amount = trunc(p.amount)
              AND b.expires_at > clock_timestamp()
            FOR UPDATE OF p
            """, parameters, transaction, cancellationToken: cancellationToken));
        if (payment is null || string.IsNullOrWhiteSpace(payment.TransactionRef))
            throw new InvalidPaymentHoldException();
        await transaction.CommitAsync(cancellationToken);
        return payment;
    }

    public async Task<Guid?> FindBookingAsync(string reference, decimal amount, CancellationToken token)
    {
        await using var connection = await database.CreateConnectionAsync(token);
        return await connection.QuerySingleOrDefaultAsync<Guid?>(new CommandDefinition("""
            SELECT booking_id FROM public.payments
            WHERE transaction_ref = @reference AND provider = 'vnpay'
              AND currency = 'VND' AND amount = @amount
            """, new { reference, amount }, cancellationToken: token));
    }

    public async Task<bool> ConfirmAsync(string reference, decimal amount, string responseCode,
        string transactionStatus, string? providerNumber, string? bankCode, string gatewayResponse,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT public.confirm_booking_payment(@reference, @amount, @responseCode,
                @transactionStatus, @providerNumber, @bankCode, CAST(@gatewayResponse AS jsonb))::text
            """, new { reference, amount, responseCode, transactionStatus, providerNumber, bankCode,
                gatewayResponse }, cancellationToken: cancellationToken));
        using var result = JsonDocument.Parse(json!);
        return result.RootElement.TryGetProperty("already_processed", out var processed) &&
            processed.GetBoolean();
    }
}

public sealed class InvalidPaymentHoldException : Exception;
