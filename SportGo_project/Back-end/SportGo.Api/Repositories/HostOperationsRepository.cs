using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed class HostOperationsRepository(DbConnectionFactory database)
{
    private const string OwnedCourt = """
        SELECT c.id FROM public.courts c JOIN public.venues v ON v.id = c.venue_id
        WHERE c.id = @courtId AND v.host_id = @hostId
        """;

    public Task<JsonElement> ListCourtsAsync(Guid hostId, Guid venueId, CancellationToken cancellationToken) =>
        ListAsync("""
            SELECT c.id, c.name, c.sport_id AS "sportId", c.capacity, c.is_indoor AS indoor,
                   c.base_price AS "basePrice", c.is_active AS active
            FROM public.courts c JOIN public.venues v ON v.id = c.venue_id
            WHERE v.id = @venueId AND v.host_id = @hostId ORDER BY c.name, c.id
            """, new { hostId, venueId }, cancellationToken);

    public Task<Guid?> SaveCourtAsync(Guid hostId, Guid venueId, Guid? courtId, long sportId,
        string name, int capacity, bool indoor, decimal price, bool active, CancellationToken cancellationToken)
    {
        var parameters = new { hostId, venueId, courtId, sportId, name, capacity, indoor, price, active };
        return courtId is null
            ? ScalarAsync<Guid?>("""
                INSERT INTO public.courts (venue_id, sport_id, name, capacity, is_indoor, base_price, is_active)
                SELECT v.id, s.id, @name, @capacity, @indoor, @price, @active
                FROM public.venues v CROSS JOIN public.sports s
                WHERE v.id = @venueId AND v.host_id = @hostId AND s.id = @sportId AND s.is_active
                RETURNING id
                """, parameters, cancellationToken)
            : ScalarAsync<Guid?>("""
                UPDATE public.courts c SET name = @name, sport_id = s.id, capacity = @capacity,
                    is_indoor = @indoor, base_price = @price, is_active = @active
                FROM public.venues v, public.sports s
                WHERE c.id = @courtId AND c.venue_id = v.id AND v.id = @venueId
                  AND v.host_id = @hostId AND s.id = @sportId AND s.is_active
                RETURNING c.id
                """, parameters, cancellationToken);
    }

    public Task<JsonElement> SchedulesAsync(Guid hostId, Guid courtId, CancellationToken cancellationToken) =>
        ListAsync($"""
            SELECT day_of_week AS "dayOfWeek", open_time AS "openTime", close_time AS "closeTime",
                   slot_duration AS "slotDuration", is_active AS active
            FROM public.court_schedules WHERE court_id IN ({OwnedCourt}) ORDER BY day_of_week
            """, new { hostId, courtId }, cancellationToken);

    public Task<Guid?> SaveScheduleAsync(Guid hostId, Guid courtId, short dayOfWeek, TimeOnly opens,
        TimeOnly closes, int duration, bool active, CancellationToken cancellationToken) =>
        ScalarAsync<Guid?>($"""
            INSERT INTO public.court_schedules
                (court_id, day_of_week, open_time, close_time, slot_duration, is_active)
            SELECT id, @dayOfWeek, @opens, @closes, @duration, @active FROM ({OwnedCourt}) c
            ON CONFLICT (court_id, day_of_week) DO UPDATE SET open_time = EXCLUDED.open_time,
                close_time = EXCLUDED.close_time, slot_duration = EXCLUDED.slot_duration,
                is_active = EXCLUDED.is_active
            RETURNING id
            """, new { hostId, courtId, dayOfWeek, opens, closes, duration, active }, cancellationToken);

    public Task<JsonElement> SlotsAsync(Guid hostId, Guid courtId, DateOnly date,
        CancellationToken cancellationToken) =>
        ListAsync($"""
            SELECT id, start_at AS "startAt", end_at AS "endAt", price, status::text
            FROM public.court_slots WHERE court_id IN ({OwnedCourt})
              AND start_at >= (@date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
              AND start_at < ((@date::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
            ORDER BY start_at, id
            """, new { hostId, courtId, date }, cancellationToken);

    public Task<Guid?> CreateSlotAsync(Guid hostId, Guid courtId, DateTimeOffset starts,
        DateTimeOffset ends, decimal price, CancellationToken cancellationToken) =>
        ScalarAsync<Guid?>($"""
            INSERT INTO public.court_slots (court_id, start_at, end_at, price, status)
            SELECT id, @starts, @ends, @price, 'available' FROM ({OwnedCourt}) c
            WHERE @starts > clock_timestamp()
            RETURNING id
            """, new { hostId, courtId, starts = starts.UtcDateTime, ends = ends.UtcDateTime, price },
            cancellationToken);

    public Task<Guid?> SetSlotBlockedAsync(Guid hostId, Guid courtId, Guid id, bool blocked,
        string? reason, CancellationToken cancellationToken) =>
        ScalarAsync<Guid?>($"""
            UPDATE public.court_slots
            SET status = CASE WHEN @blocked THEN 'blocked'::public.slot_status ELSE 'available'::public.slot_status END,
                blocked_reason = CASE WHEN @blocked THEN @reason ELSE NULL END
            WHERE id = @id AND court_id IN ({OwnedCourt}) AND start_at > clock_timestamp()
              AND status IN ('available', 'blocked')
            RETURNING id
            """, new { hostId, courtId, id, blocked, reason }, cancellationToken);

    public Task<JsonElement> BookingsAsync(Guid hostId, int page, CancellationToken cancellationToken) =>
        ListAsync("""
            SELECT b.id, b.booking_code AS "bookingCode", v.name AS venue, b.status::text,
                   COALESCE(p.full_name, 'Khách hàng') AS customer,
                   details.courts, details.start_at AS "startAt", details.end_at AS "endAt",
                   b.total_amount AS "totalAmount", b.created_at AS "createdAt"
            FROM public.bookings b
            JOIN public.venues v ON v.id = b.venue_id
            LEFT JOIN public.profiles p ON p.id = b.customer_id
            LEFT JOIN LATERAL (
                SELECT string_agg(DISTINCT i.court_name, ', ') AS courts,
                       min(i.start_at) AS start_at, max(i.end_at) AS end_at
                FROM public.booking_items i WHERE i.booking_id = b.id
            ) details ON true
            WHERE v.host_id = @hostId ORDER BY b.created_at DESC, b.id
            LIMIT 30 OFFSET ((@page - 1) * 30)
            """, new { hostId, page }, cancellationToken);

    public Task<JsonElement> ServicesAsync(Guid hostId, Guid venueId, CancellationToken cancellationToken) =>
        ListAsync("""
            SELECT s.id, s.name, s.description, s.price, s.unit, s.is_active AS active
            FROM public.services s JOIN public.venues v ON v.id = s.venue_id
            WHERE v.id = @venueId AND v.host_id = @hostId ORDER BY s.name, s.id
            """, new { hostId, venueId }, cancellationToken);

    public Task<Guid?> SaveServiceAsync(Guid hostId, Guid venueId, Guid? id, string name,
        string? description, decimal price, string? unit, bool active, CancellationToken cancellationToken)
    {
        var values = new { hostId, venueId, id, name, description, price, unit, active };
        return id is null
            ? ScalarAsync<Guid?>("""
                INSERT INTO public.services (venue_id, name, description, price, unit, is_active)
                SELECT id, @name, @description, @price, @unit, @active FROM public.venues
                WHERE id = @venueId AND host_id = @hostId RETURNING id
                """, values, cancellationToken)
            : ScalarAsync<Guid?>("""
                UPDATE public.services s SET name = @name, description = @description, price = @price,
                    unit = @unit, is_active = @active
                FROM public.venues v WHERE s.venue_id = v.id AND v.host_id = @hostId
                    AND v.id = @venueId AND s.id = @id RETURNING s.id
                """, values, cancellationToken);
    }

    public Task<JsonElement> PricingAsync(Guid hostId, Guid courtId, CancellationToken cancellationToken) =>
        ListAsync($"""
            SELECT id, name, day_of_week AS "dayOfWeek", start_time AS "startTime",
                   end_time AS "endTime", price_per_hour AS "pricePerHour", priority,
                   effective_from AS "effectiveFrom", effective_to AS "effectiveTo", is_active AS active
            FROM public.pricing_rules WHERE court_id IN ({OwnedCourt}) ORDER BY priority DESC, name, id
            """, new { hostId, courtId }, cancellationToken);

    public Task<Guid?> SavePricingAsync(Guid hostId, Guid courtId, Guid? id, string name, short? day,
        TimeOnly starts, TimeOnly ends, decimal price, int priority, DateOnly? from, DateOnly? to,
        bool active, CancellationToken cancellationToken)
    {
        var values = new { hostId, courtId, id, name, day, starts, ends, price, priority, from, to, active };
        return id is null
            ? ScalarAsync<Guid?>($"""
                INSERT INTO public.pricing_rules (court_id, name, day_of_week, start_time, end_time,
                    price_per_hour, priority, effective_from, effective_to, is_active)
                SELECT id, @name, @day, @starts, @ends, @price, @priority, @from, @to, @active FROM ({OwnedCourt}) c
                RETURNING id
                """, values, cancellationToken)
            : ScalarAsync<Guid?>($"""
                UPDATE public.pricing_rules SET name = @name, day_of_week = @day, start_time = @starts,
                    end_time = @ends, price_per_hour = @price, priority = @priority,
                    effective_from = @from, effective_to = @to, is_active = @active
                WHERE id = @id AND court_id IN ({OwnedCourt}) RETURNING id
                """, values, cancellationToken);
    }

    public Task<JsonElement> ReviewsAsync(Guid hostId, int page, CancellationToken cancellationToken) =>
        ListAsync("""
            SELECT r.id, v.name AS venue, r.rating, r.comment, r.host_reply AS "hostReply",
                   r.is_visible AS visible, r.created_at AS "createdAt"
            FROM public.reviews r JOIN public.venues v ON v.id = r.venue_id
            WHERE v.host_id = @hostId ORDER BY r.created_at DESC, r.id
            LIMIT 30 OFFSET ((@page - 1) * 30)
            """, new { hostId, page }, cancellationToken);

    public Task<Guid?> ReplyReviewAsync(Guid hostId, Guid id, string reply, CancellationToken cancellationToken) =>
        ScalarAsync<Guid?>("""
            UPDATE public.reviews r SET host_reply = @reply, replied_at = clock_timestamp()
            FROM public.venues v WHERE r.venue_id = v.id AND v.host_id = @hostId
              AND r.id = @id AND r.is_visible RETURNING r.id
            """, new { hostId, id, reply }, cancellationToken);

    private async Task<JsonElement> ListAsync(string query, object parameters, CancellationToken cancellationToken)
    {
        var json = await ScalarAsync<string>($"SELECT COALESCE(jsonb_agg(to_jsonb(q)), '[]'::jsonb)::text FROM ({query}) q",
            parameters, cancellationToken);
        return JsonSerializer.Deserialize<JsonElement>(json!);
    }

    private async Task<T?> ScalarAsync<T>(string query, object parameters, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<T>(new CommandDefinition(query, parameters,
            cancellationToken: cancellationToken));
    }
}
