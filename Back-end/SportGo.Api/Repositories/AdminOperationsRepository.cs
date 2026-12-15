using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed class AdminOperationsRepository(DbConnectionFactory database)
{
    public async Task<JsonElement> CancellationRequestsAsync(int page, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.created_at DESC), '[]'::jsonb)::text
            FROM (SELECT cr.id, cr.booking_id AS "bookingId", b.booking_code AS "bookingCode",
                         p.full_name AS customer, v.name AS venue, cr.reason,
                         cr.status::text AS status, cr.rejection_reason AS "rejectionReason",
                         cr.created_at AS "createdAt", b.total_amount AS amount
                  FROM public.cancellation_requests cr
                  JOIN public.bookings b ON b.id=cr.booking_id
                  JOIN public.venues v ON v.id=b.venue_id
                  LEFT JOIN public.profiles p ON p.id=cr.customer_id
                  WHERE (@status::text IS NULL OR cr.status::text=@status)
                  ORDER BY cr.created_at DESC LIMIT 30 OFFSET ((@page-1)*30)) q
            """, new { page, status = (string?)null }, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json ?? "[]");
    }

    public Task<JsonElement?> ApproveCancellationAsync(Guid adminId, Guid requestId, CancellationToken token) => QueryJsonAsync(
        "SELECT public.approve_booking_cancellation(@adminId,@requestId)::text", new { adminId, requestId }, token);

    public Task<JsonElement?> RejectCancellationAsync(Guid adminId, Guid requestId, string reason, CancellationToken token) => QueryJsonAsync(
        "SELECT public.reject_booking_cancellation(@adminId,@requestId,@reason)::text", new { adminId, requestId, reason }, token);

    private async Task<JsonElement?> QueryJsonAsync(string sql, object args, CancellationToken token)
    {
        await using var connection = await database.CreateConnectionAsync(token);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition(sql, args, cancellationToken: token));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }
    public async Task<System.Text.Json.JsonElement> ReportAsync(DateOnly from, DateOnly to,
        Guid? venueId, long? sportId, string? status, string? voucherCode,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            WITH filtered AS (
                SELECT b.id, b.booking_code, b.status::text AS status, b.created_at,
                       b.total_amount, b.discount_amount, v.id AS venue_id, v.name AS venue,
                       (SELECT COALESCE(sum(p.amount), 0) FROM public.payments p
                        WHERE p.booking_id = b.id AND p.status = 'success') AS paid_amount,
                       (SELECT COALESCE(sum(r.amount), 0) FROM public.refunds r
                        WHERE r.booking_id = b.id AND r.status::text IN ('success', 'completed')) AS refunded_amount,
                       (SELECT vc.code FROM public.voucher_usages vu
                        JOIN public.vouchers vc ON vc.id = vu.voucher_id
                        WHERE vu.booking_id = b.id LIMIT 1) AS voucher_code
                FROM public.bookings b
                JOIN public.venues v ON v.id = b.venue_id
                WHERE b.created_at >= (@from::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                  AND b.created_at < ((@to::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                  AND (@venueId::uuid IS NULL OR v.id = @venueId)
                  AND (@status::text IS NULL OR b.status::text = @status)
                  AND (@voucherCode::text IS NULL OR EXISTS (
                      SELECT 1 FROM public.voucher_usages vu JOIN public.vouchers vc ON vc.id = vu.voucher_id
                      WHERE vu.booking_id = b.id AND lower(vc.code) = lower(@voucherCode)))
                  AND (@sportId::bigint IS NULL OR EXISTS (
                      SELECT 1 FROM public.booking_items bi JOIN public.court_slots cs ON cs.id = bi.slot_id
                      JOIN public.courts c ON c.id = cs.court_id
                      WHERE bi.booking_id = b.id AND c.sport_id = @sportId))
            ),
            summary AS (
                SELECT count(*)::int AS bookings,
                       COALESCE(sum(COALESCE(total_amount, 0) + COALESCE(discount_amount, 0)), 0) AS gross,
                       COALESCE(sum(discount_amount), 0) AS discounts,
                       COALESCE(sum(refunded_amount), 0) AS refunded,
                       COALESCE(sum(paid_amount), 0) - COALESCE(sum(refunded_amount), 0) AS net,
                       CASE WHEN count(*) = 0 THEN 0::numeric ELSE
                           count(*) FILTER (WHERE status IN ('cancelled','expired'))::numeric * 100 / count(*)
                       END AS cancelled_rate,
                       count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
                       count(*) FILTER (WHERE status = 'expired')::int AS expired
                FROM filtered
            ),
            venue_stats AS (
                SELECT f.venue_id, f.venue,
                       sum(f.paid_amount) - sum(f.refunded_amount) AS revenue,
                       count(DISTINCT f.id)::int AS bookings
                FROM filtered f GROUP BY f.venue_id, f.venue
            ),
            slot_stats AS (
                SELECT c.venue_id,
                       count(*) FILTER (WHERE b.status::text IN ('confirmed', 'completed'))::numeric * 100 /
                           NULLIF(count(*) FILTER (WHERE cs.status::text <> 'blocked'), 0) AS fill_rate
                FROM public.court_slots cs JOIN public.courts c ON c.id = cs.court_id
                LEFT JOIN public.booking_items bi ON bi.slot_id = cs.id
                LEFT JOIN public.bookings b ON b.id = bi.booking_id
                WHERE cs.start_at >= (@from::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                  AND cs.start_at < ((@to::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
                  AND (@venueId::uuid IS NULL OR c.venue_id = @venueId)
                  AND (@sportId::bigint IS NULL OR c.sport_id = @sportId)
                GROUP BY c.venue_id
            ),
            venue_performance AS (
                SELECT vs.venue_id, vs.venue, vs.revenue, vs.bookings,
                       COALESCE(ss.fill_rate, 0) AS fill_rate
                FROM venue_stats vs LEFT JOIN slot_stats ss ON ss.venue_id = vs.venue_id
            ),
            hours AS (
                SELECT extract(hour FROM bi.start_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour,
                       count(DISTINCT f.id)::int AS bookings
                FROM filtered f JOIN public.booking_items bi ON bi.booking_id = f.id
                GROUP BY 1
            ),
            voucher_stats AS (
                SELECT f.voucher_code AS code, count(*)::int AS bookings,
                       sum(f.discount_amount) AS discount_amount,
                       sum(f.paid_amount) - sum(f.refunded_amount) AS net_revenue
                FROM filtered f WHERE f.voucher_code IS NOT NULL
                GROUP BY f.voucher_code
            )
            SELECT jsonb_build_object(
                'from', @from::date, 'to', @to::date,
                'summary', (SELECT to_jsonb(s) FROM summary s),
                'venues', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.revenue DESC, x.venue)
                    FROM (SELECT * FROM venue_performance ORDER BY revenue DESC, venue LIMIT 10) x), '[]'::jsonb),
                'fillRates', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.fill_rate DESC, x.venue)
                    FROM (SELECT * FROM venue_performance ORDER BY fill_rate DESC, venue LIMIT 10) x), '[]'::jsonb),
                'peakHours', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.bookings DESC, x.hour)
                    FROM (SELECT * FROM hours ORDER BY bookings DESC, hour LIMIT 8) x), '[]'::jsonb),
                'vouchers', COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.bookings DESC, x.code)
                    FROM (SELECT * FROM voucher_stats ORDER BY bookings DESC, code LIMIT 20) x), '[]'::jsonb),
                'venuesFilter', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name), '[]'::jsonb)
                    FROM public.venues WHERE status::text = 'approved'),
                'sportsFilter', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY name), '[]'::jsonb)
                    FROM public.sports WHERE is_active)
            )::text
            """, new { from, to, venueId, sportId, status, voucherCode }, cancellationToken: cancellationToken));
        using var document = System.Text.Json.JsonDocument.Parse(json ?? "{}");
        return document.RootElement.Clone();
    }

    public async Task<JsonElement> AttentionAsync(CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            WITH attention AS (
                SELECT 'cancellation_request' AS kind, cr.booking_id AS id,
                       b.booking_code AS code, b.contact_name AS customer,
                       cr.reason AS description, cr.created_at AS occurred_at
                FROM public.cancellation_requests cr
                JOIN public.bookings b ON b.id = cr.booking_id
                WHERE cr.status::text = 'pending'
                UNION ALL
                SELECT 'cancelled_booking' AS kind, b.id, b.booking_code AS code,
                       b.contact_name AS customer, b.cancellation_reason AS description,
                       b.created_at AS occurred_at
                FROM public.bookings b
                WHERE b.status::text = 'cancelled'
                UNION ALL
                SELECT 'refund_request' AS kind, b.id, b.booking_code AS code,
                       b.contact_name AS customer, r.reason AS description,
                       r.created_at AS occurred_at
                FROM public.refunds r
                JOIN public.bookings b ON b.id = r.booking_id
                WHERE lower(r.status::text) NOT IN
                    ('success', 'completed', 'rejected', 'cancelled', 'refunded', 'failed')
                UNION ALL
                SELECT 'venue_review' AS kind, v.id, v.name AS code,
                       p.full_name AS customer, 'Yêu cầu duyệt địa điểm mới' AS description,
                       v.created_at AS occurred_at
                FROM public.venues v
                LEFT JOIN public.profiles p ON p.id = v.host_id
                WHERE v.status::text = 'pending'
            )
            SELECT COALESCE(jsonb_agg(to_jsonb(q) ORDER BY q.occurred_at DESC), '[]'::jsonb)::text
            FROM (SELECT * FROM attention ORDER BY occurred_at DESC LIMIT 50) q
            """, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    public async Task<JsonElement> OverviewAsync(int days, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            WITH clock AS (
                SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
                       date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS month_start
            ), bounds AS (
                SELECT today, month_start, today - (@days - 1) AS from_day,
                       today::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS today_start,
                       (today + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS tomorrow_start,
                       month_start::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh' AS month_begin
                FROM clock
            ), day_series AS (
                SELECT generate_series(from_day::timestamp, today::timestamp, interval '1 day')::date AS day
                FROM bounds
            ), daily_revenue AS (
                SELECT (p.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                       sum(p.amount) AS amount
                FROM public.payments p CROSS JOIN bounds x
                WHERE p.status::text = 'success' AND p.paid_at >= x.from_day::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                  AND p.paid_at < x.tomorrow_start
                GROUP BY 1
            ), daily_bookings AS (
                SELECT (b.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS day,
                       count(*)::int AS total
                FROM public.bookings b CROSS JOIN bounds x
                WHERE b.created_at >= x.from_day::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                  AND b.created_at < x.tomorrow_start
                GROUP BY 1
            ), sport_bookings AS (
                SELECT DISTINCT b.id AS booking_id, s.id AS sport_id, s.name AS sport
                FROM public.bookings b
                JOIN public.booking_items bi ON bi.booking_id = b.id
                JOIN public.court_slots cs ON cs.id = bi.slot_id
                JOIN public.courts c ON c.id = cs.court_id
                JOIN public.sports s ON s.id = c.sport_id
                CROSS JOIN bounds x
                WHERE b.created_at >= x.from_day::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                  AND b.created_at < x.tomorrow_start
            ), sport_totals AS (
                SELECT sport_id, sport, count(*)::int AS bookings
                FROM sport_bookings GROUP BY sport_id, sport
            ), sport_shares AS (
                SELECT sport, bookings,
                       round(bookings * 100.0 / NULLIF(sum(bookings) OVER (), 0), 1) AS percentage
                FROM sport_totals
            )
            SELECT jsonb_build_object(
                'kpis', jsonb_build_object(
                    'todayRevenue', (SELECT COALESCE(sum(p.amount), 0) FROM public.payments p, bounds x
                        WHERE p.status::text = 'success' AND p.paid_at >= x.today_start AND p.paid_at < x.tomorrow_start),
                    'monthRevenue', (SELECT COALESCE(sum(p.amount), 0) FROM public.payments p, bounds x
                        WHERE p.status::text = 'success' AND p.paid_at >= x.month_begin AND p.paid_at < x.tomorrow_start),
                    'newBookings', (SELECT count(*)::int FROM public.bookings b, bounds x
                        WHERE b.created_at >= x.today_start AND b.created_at < x.tomorrow_start),
                    'activeCourts', (SELECT count(*)::int FROM public.courts c
                        JOIN public.venues v ON v.id = c.venue_id
                        JOIN public.sports s ON s.id = c.sport_id
                        WHERE c.is_active AND s.is_active AND v.status::text = 'approved'),
                    'totalUsers', (SELECT count(*)::int FROM public.profiles p
                        WHERE p.role::text IN ('customer', 'host')),
                    'pendingRefunds', (SELECT count(*)::int FROM public.refunds r
                        WHERE lower(r.status::text) NOT IN
                        ('success', 'completed', 'rejected', 'cancelled', 'refunded', 'failed')),
                    'pendingVenues', (SELECT count(*)::int FROM public.venues v WHERE v.status::text = 'pending'),
                    'pendingReviews', (SELECT count(*)::int FROM public.reviews r WHERE NOT r.is_visible)
                ),
                'daily', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'date', d.day, 'revenue', COALESCE(dr.amount, 0), 'bookings', COALESCE(db.total, 0)
                    ) ORDER BY d.day), '[]'::jsonb)
                    FROM day_series d
                    LEFT JOIN daily_revenue dr ON dr.day = d.day
                    LEFT JOIN daily_bookings db ON db.day = d.day),
                'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'name', sport, 'bookings', bookings, 'percentage', percentage
                    ) ORDER BY bookings DESC, sport), '[]'::jsonb) FROM sport_shares),
                'latestBookings', (SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb) FROM (
                    SELECT b.id, b.booking_code AS "bookingCode", v.name AS venue,
                           b.contact_name AS customer, b.status::text AS status,
                           b.total_amount AS amount, b.created_at AS "createdAt"
                    FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
                    ORDER BY b.created_at DESC, b.id DESC LIMIT 8
                ) q),
                'cancelledBookings', (SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb) FROM (
                    SELECT b.id, b.booking_code AS "bookingCode", v.name AS venue,
                           b.contact_name AS customer, b.cancellation_reason AS reason,
                           b.created_at AS "createdAt"
                    FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
                    WHERE b.status::text = 'cancelled'
                    ORDER BY b.created_at DESC, b.id DESC LIMIT 8
                ) q),
                'refundRequests', (SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb) FROM (
                    SELECT r.id, b.id AS "bookingId", b.booking_code AS "bookingCode",
                           v.name AS venue, b.contact_name AS customer, r.amount,
                           r.reason, r.status::text AS status, r.created_at AS "createdAt"
                    FROM public.refunds r JOIN public.bookings b ON b.id = r.booking_id
                    JOIN public.venues v ON v.id = b.venue_id
                    WHERE lower(r.status::text) NOT IN
                        ('success', 'completed', 'rejected', 'cancelled', 'refunded', 'failed')
                    ORDER BY r.created_at DESC, r.id DESC LIMIT 8
                ) q),
                'pendingVenues', (SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb) FROM (
                    SELECT v.id, v.name, v.address, p.full_name AS "hostName", v.created_at AS "createdAt"
                    FROM public.venues v LEFT JOIN public.profiles p ON p.id = v.host_id
                    WHERE v.status::text = 'pending'
                    ORDER BY v.created_at DESC, v.id DESC LIMIT 8
                ) q),
                'pendingReviews', (SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb) FROM (
                    SELECT r.id, v.name AS venue, p.full_name AS customer, r.rating,
                           r.comment, r.created_at AS "createdAt"
                    FROM public.reviews r JOIN public.venues v ON v.id = r.venue_id
                    LEFT JOIN public.profiles p ON p.id = r.customer_id
                    WHERE NOT r.is_visible
                    ORDER BY r.created_at DESC, r.id DESC LIMIT 8
                ) q)
            )::text
            """, new { days }, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    public async Task<JsonElement?> FindBookingAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT jsonb_build_object(
                'id', b.id, 'bookingCode', b.booking_code, 'status', b.status::text,
                'venueName', v.name, 'customerName', b.contact_name,
                'customerPhone', b.contact_phone, 'customerEmail', b.contact_email,
                'customerNote', b.customer_note, 'createdAt', b.created_at,
                'expiresAt', b.expires_at, 'courtSubtotal', b.court_subtotal,
                'serviceSubtotal', b.service_subtotal, 'discountAmount', b.discount_amount,
                'totalAmount', b.total_amount, 'cancellationReason', b.cancellation_reason,
                'cancellationRequest', (SELECT jsonb_build_object(
                    'id', cr.id, 'status', cr.status::text, 'reason', cr.reason,
                    'rejectionReason', cr.rejection_reason, 'createdAt', cr.created_at)
                    FROM public.cancellation_requests cr
                    WHERE cr.booking_id = b.id
                    ORDER BY cr.created_at DESC, cr.id DESC LIMIT 1),
                'voucherCode', (SELECT v.code FROM public.voucher_usages vu
                    JOIN public.vouchers v ON v.id = vu.voucher_id
                    WHERE vu.booking_id = b.id LIMIT 1),
                'slots', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'courtName', i.court_name, 'startAt', i.start_at,
                        'endAt', i.end_at, 'unitPrice', i.unit_price) ORDER BY i.start_at, i.id)
                    FROM public.booking_items i WHERE i.booking_id = b.id), '[]'::jsonb),
                'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'name', s.service_name, 'quantity', s.quantity,
                        'unitPrice', s.unit_price, 'subtotal', s.subtotal) ORDER BY s.service_name, s.id)
                    FROM public.booking_services s WHERE s.booking_id = b.id), '[]'::jsonb),
                'payments', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'reference', p.transaction_ref, 'provider', p.provider,
                        'amount', p.amount, 'status', p.status::text, 'createdAt', p.created_at)
                    ORDER BY p.created_at DESC, p.id DESC)
                    FROM public.payments p WHERE p.booking_id = b.id), '[]'::jsonb),
                'refunds', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'id', r.id, 'amount', r.amount, 'reason', r.reason,
                        'status', r.status::text, 'createdAt', r.created_at)
                    ORDER BY r.created_at DESC, r.id DESC)
                    FROM public.refunds r WHERE r.booking_id = b.id), '[]'::jsonb)
            )::text
            FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
            WHERE b.id = @id
            """, new { id }, cancellationToken: cancellationToken));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }

    public async Task<RefundPayment?> FindRefundPaymentAsync(Guid bookingId, Guid refundId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<RefundPayment>(new CommandDefinition("""
            SELECT r.id AS "RefundId", b.id AS "BookingId", p.id AS "PaymentId",
                   p.transaction_ref AS "TransactionRef", r.amount AS "Amount", r.reason AS "Reason",
                   COALESCE(p.paid_at, p.created_at) AS "TransactionAt", p.status::text AS "PaymentStatus",
                   b.status::text AS "BookingStatus", p.provider AS "Provider",
                   r.status::text AS "RefundStatus"
            FROM public.refunds r
            JOIN public.bookings b ON b.id = r.booking_id
            JOIN public.payments p ON p.id = r.payment_id
            WHERE b.id = @bookingId AND r.id = @refundId
            FOR UPDATE OF r, b
            """, new { bookingId, refundId }, cancellationToken: cancellationToken));
    }

    public async Task<bool> CompleteRefundAsync(Guid refundId, Guid bookingId, Guid paymentId, Guid processedBy,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        await using var transaction = await connection.BeginTransactionAsync(cancellationToken);
        var refundUpdated = await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.refunds
            SET status = 'completed', processed_by = @processedBy, processed_at = clock_timestamp()
            WHERE id = @refundId AND booking_id = @bookingId AND status::text = 'pending'
            """, new { refundId, bookingId, processedBy }, transaction, cancellationToken: cancellationToken));
        if (refundUpdated != 1)
        {
            await transaction.RollbackAsync(cancellationToken);
            return false;
        }
        var paymentUpdated = await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.payments SET status = 'refunded'
            WHERE id = @paymentId AND booking_id = @bookingId AND status::text = 'success'
            """, new { paymentId, bookingId }, transaction, cancellationToken: cancellationToken));
        if (paymentUpdated != 1)
        {
            await transaction.RollbackAsync(cancellationToken);
            return false;
        }
        await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.bookings SET status = 'refunded', updated_at = clock_timestamp()
            WHERE id = @bookingId AND status::text = 'cancelled_refund_pending'
            """, new { bookingId }, transaction, cancellationToken: cancellationToken));
        await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<bool> MarkRefundProcessingAsync(Guid refundId, Guid bookingId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var updated = await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.refunds SET status = 'processing'
            WHERE id = @refundId AND booking_id = @bookingId AND status::text = 'pending'
            """, new { refundId, bookingId }, cancellationToken: cancellationToken));
        return updated == 1;
    }

    public async Task<bool> RejectRefundAsync(Guid refundId, Guid bookingId, Guid processedBy,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var updated = await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.refunds
            SET status = 'rejected', processed_by = @processedBy, processed_at = clock_timestamp()
            WHERE id = @refundId AND booking_id = @bookingId AND status::text = 'pending'
            """, new { refundId, bookingId, processedBy }, cancellationToken: cancellationToken));
        return updated == 1;
    }

    public sealed record RefundPayment(Guid RefundId, Guid BookingId, Guid PaymentId,
        string TransactionRef, decimal Amount, string Reason, DateTime TransactionAt,
        string PaymentStatus, string BookingStatus, string Provider, string RefundStatus);

    public async Task<JsonElement?> ListAsync(string resource, int page, CancellationToken cancellationToken)
    {
        var query = resource switch
        {
            "users" => """
                SELECT id, full_name AS name, role::text, is_active AS active
                FROM public.profiles ORDER BY created_at DESC, id
                """,
            "courts" => """
                SELECT c.id, c.name, v.name AS venue, s.name AS sport, c.is_active AS active
                FROM public.courts c JOIN public.venues v ON v.id = c.venue_id
                JOIN public.sports s ON s.id = c.sport_id ORDER BY v.name, c.name, c.id
                """,
            "sports" => """
                SELECT id, name, slug, is_active AS active FROM public.sports ORDER BY name, id
                """,
            "bookings" => """
                SELECT b.id, b.booking_code AS code, v.name AS venue,
                       (SELECT vc.code FROM public.voucher_usages vu
                        JOIN public.vouchers vc ON vc.id = vu.voucher_id
                        WHERE vu.booking_id = b.id LIMIT 1) AS voucher,
                       b.status::text AS status,
                       COALESCE((SELECT p.status::text FROM public.payments p
                        WHERE p.booking_id = b.id ORDER BY p.created_at DESC, p.id DESC LIMIT 1),
                        'not_paid') AS "paymentStatus",
                       (SELECT r.id FROM public.refunds r
                        WHERE r.booking_id = b.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS "refundId",
                       (SELECT r.status::text FROM public.refunds r
                        WHERE r.booking_id = b.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS "refundStatus",
                       (SELECT r.reason FROM public.refunds r
                        WHERE r.booking_id = b.id ORDER BY r.created_at DESC, r.id DESC LIMIT 1) AS "refundReason",
                       (SELECT cr.id FROM public.cancellation_requests cr
                        WHERE cr.booking_id = b.id AND cr.status = 'pending' LIMIT 1) AS "cancelRequestId",
                       b.total_amount AS amount
                FROM public.bookings b JOIN public.venues v ON v.id = b.venue_id
                ORDER BY b.created_at DESC, b.id
                """,
            "payments" => """
                SELECT p.id, p.transaction_ref AS reference, p.booking_id AS booking,
                       b.booking_code AS "bookingCode", p.provider, p.amount, p.status::text
                FROM public.payments p
                JOIN public.bookings b ON b.id = p.booking_id
                ORDER BY p.created_at DESC, p.id
                """,
            "reconciliation" => """
                SELECT p.id, p.transaction_ref AS reference, p.booking_id AS booking,
                       b.booking_code AS "bookingCode", p.amount, p.status::text
                FROM public.payments p
                JOIN public.bookings b ON b.id = p.booking_id
                WHERE p.status = 'requires_review' ORDER BY p.created_at DESC, p.id
                """,
            "vouchers" => """
                SELECT id, code, name, discount_type::text AS "discountType", discount_value AS "discountValue",
                       expires_at AS "expiresAt", is_active AS active
                FROM public.vouchers ORDER BY created_at DESC, id
                """,
            "reviews" => """
                SELECT r.id, v.name AS venue, r.rating, r.comment, r.is_visible AS visible
                FROM public.reviews r JOIN public.venues v ON v.id = r.venue_id
                ORDER BY r.created_at DESC, r.id
                """,
            "refunds" => """
                SELECT id, booking_id AS booking, amount, reason, status::text
                FROM public.refunds ORDER BY created_at DESC, id
                """,
            _ => null
        };
        if (query is null)
        {
            return null;
        }

        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition($"""
            SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb)::text
            FROM ({query} LIMIT 30 OFFSET ((@page - 1) * 30)) q
            """, new { page }, cancellationToken: cancellationToken));
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    public async Task<bool> SetReviewVisibilityAsync(Guid id, bool visible, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.reviews SET is_visible = @visible WHERE id = @id
            """, new { id, visible }, cancellationToken: cancellationToken)) == 1;
    }

    public async Task<bool> SetAccountActiveAsync(Guid id, bool active, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteAsync(new CommandDefinition("""
            UPDATE public.profiles SET is_active = @active
            WHERE id = @id AND role IN ('customer', 'host')
            """, new { id, active }, cancellationToken: cancellationToken)) == 1;
    }

    public async Task CreateAccountProfileAsync(Guid id, string fullName, string role,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var roleLiteral = role switch
        {
            "customer" => "'customer'",
            "host" => "'host'",
            _ => throw new ArgumentOutOfRangeException(nameof(role))
        };
        await connection.ExecuteAsync(new CommandDefinition($"""
            INSERT INTO public.profiles (id, full_name, role, is_active)
            VALUES (@id, @fullName, {roleLiteral}, TRUE)
            ON CONFLICT (id) DO UPDATE
            SET full_name = EXCLUDED.full_name, role = EXCLUDED.role, is_active = TRUE
            """, new { id, fullName }, cancellationToken: cancellationToken));
    }

    public async Task<bool> IsDeletableAccountAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS (
                SELECT 1 FROM public.profiles
                WHERE id = @id AND role IN ('customer', 'host')
            )
            """, new { id }, cancellationToken: cancellationToken));
    }
}
