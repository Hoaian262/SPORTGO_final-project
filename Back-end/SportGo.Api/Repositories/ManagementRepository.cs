using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record ManagementTotals(int Venues, int ActiveVenues, int Courts, int ActiveCourts, int Bookings,
    int TodayBookings, decimal SuccessfulPayments);
public sealed record ManagedVenue(Guid Id, string Name, string Slug, string Address, string? District,
    string Status, string? RejectionReason, int CourtCount = 0, int ActiveCourtCount = 0,
    string? HostName = null, string? Description = null, string? CoverImage = null);
/// <summary>Venue fields returned after a host or admin changes a venue application.</summary>
public sealed record VenueMutationResult(Guid Id, string Name, string Slug, string Address,
    string? District, string Status, string? RejectionReason);
public sealed record ManagedCourt(Guid Id, string Name, string Sport, int Capacity, bool Indoor,
    decimal BasePrice, bool Active);

public sealed class ManagementRepository(DbConnectionFactory database)
{
    private const string VenueFields = """
        id AS "Id", name AS "Name", slug AS "Slug", address AS "Address", district AS "District",
        status::text AS "Status", rejection_reason AS "RejectionReason"
        """;

    public async Task<ManagementTotals> DashboardAsync(Guid? hostId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleAsync<ManagementTotals>(new CommandDefinition("""
            WITH scope AS (SELECT id FROM public.venues WHERE @hostId::uuid IS NULL OR host_id = @hostId),
            relevant_bookings AS (SELECT b.id FROM public.bookings b JOIN scope v ON v.id = b.venue_id),
            local_today AS (
                SELECT ((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::timestamp
                    AT TIME ZONE 'Asia/Ho_Chi_Minh') AS starts,
                    (((now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + 1)::timestamp
                    AT TIME ZONE 'Asia/Ho_Chi_Minh') AS ends
            )
            SELECT (SELECT count(*)::int FROM scope) AS Venues,
                   (SELECT count(*)::int FROM public.venues v JOIN scope s ON s.id = v.id
                    WHERE v.status = 'approved') AS ActiveVenues,
                   (SELECT count(*)::int FROM public.courts c JOIN scope v ON v.id = c.venue_id) AS Courts,
                   (SELECT count(*)::int FROM public.courts c JOIN scope v ON v.id = c.venue_id
                    WHERE c.is_active) AS ActiveCourts,
                   (SELECT count(*)::int FROM relevant_bookings) AS Bookings,
                   (SELECT count(DISTINCT b.id)::int FROM public.bookings b
                    JOIN scope v ON v.id = b.venue_id
                    JOIN public.booking_items i ON i.booking_id = b.id
                    CROSS JOIN local_today d
                    WHERE i.start_at >= d.starts AND i.start_at < d.ends) AS TodayBookings,
                   (SELECT COALESCE(sum(p.amount), 0) FROM public.payments p
                    JOIN relevant_bookings b ON b.id = p.booking_id
                    WHERE p.status = 'success') AS SuccessfulPayments
            """, new { hostId }, cancellationToken: cancellationToken));
    }

    public async Task<IEnumerable<ManagedVenue>> ListVenuesAsync(Guid? hostId, bool pendingOnly,
        int page, CancellationToken cancellationToken, string? status = null, string? district = null,
        string? search = null, string sortBy = "newest")
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<ManagedVenue>(new CommandDefinition($"""
            SELECT v.id AS "Id", v.name AS "Name", v.slug AS "Slug", v.address AS "Address",
                   v.district AS "District", v.status::text AS "Status",
                   v.rejection_reason AS "RejectionReason",
                   COUNT(c.id)::int AS "CourtCount",
                   COUNT(c.id) FILTER (WHERE c.is_active)::int AS "ActiveCourtCount",
                   p.full_name AS "HostName", v.description AS "Description", v.cover_image AS "CoverImage"
            FROM public.venues v
            LEFT JOIN public.profiles p ON p.id = v.host_id
            LEFT JOIN public.courts c ON c.venue_id = v.id
            WHERE (@hostId::uuid IS NULL OR v.host_id = @hostId)
              AND (NOT @pendingOnly OR v.status = 'pending')
              AND (@status::text IS NULL OR v.status::text = @status)
              AND (@district::text IS NULL OR strpos(lower(COALESCE(v.district, '')), lower(@district)) > 0)
              AND (@search::text IS NULL OR strpos(lower(v.name || ' ' || v.address || ' ' ||
                   COALESCE(v.district, '') || ' ' || v.slug), lower(@search)) > 0)
            GROUP BY v.id, p.full_name
            ORDER BY CASE WHEN @sortBy = 'review-first' THEN
                         CASE v.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1
                              WHEN 'rejected' THEN 2 ELSE 3 END END ASC,
                     CASE WHEN @sortBy = 'newest' THEN v.created_at END DESC,
                     CASE WHEN @sortBy = 'oldest' THEN v.created_at END ASC,
                     CASE WHEN @sortBy = 'name' THEN lower(v.name) END ASC,
                     CASE WHEN @sortBy = 'courts' THEN COUNT(c.id) END DESC,
                     v.created_at DESC, v.id
            LIMIT 30 OFFSET ((@page - 1) * 30)
            """, new { hostId, pendingOnly, page, status, district, search, sortBy },
            cancellationToken: cancellationToken));
    }

    public async Task<IEnumerable<ManagedCourt>> ListVenueCourtsAsync(Guid venueId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<ManagedCourt>(new CommandDefinition("""
            SELECT c.id, c.name, s.name AS Sport, c.capacity AS Capacity,
                   c.is_indoor AS Indoor, c.base_price AS "BasePrice", c.is_active AS Active
            FROM public.courts c
            JOIN public.sports s ON s.id = c.sport_id
            WHERE c.venue_id = @venueId
            ORDER BY c.name, c.id
            """, new { venueId }, cancellationToken: cancellationToken));
    }

    public async Task<System.Text.Json.JsonElement?> FindVenueReviewDetailsAsync(Guid venueId,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT jsonb_build_object(
                'id', v.id, 'name', v.name, 'slug', v.slug, 'description', v.description,
                'address', v.address, 'ward', v.ward, 'district', v.district, 'city', v.city,
                'phone', v.phone, 'coverImage', v.cover_image, 'status', v.status::text,
                'rejectionReason', v.rejection_reason, 'createdAt', v.created_at,
                'hostName', p.full_name,
                'courts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'name', c.name, 'sport', s.name, 'sportActive', s.is_active, 'description', c.description,
                    'surfaceType', c.surface_type, 'capacity', c.capacity, 'indoor', c.is_indoor,
                    'basePrice', c.base_price, 'active', c.is_active) ORDER BY c.name, c.id)
                    FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
                    WHERE c.venue_id = v.id), '[]'::jsonb),
                'amenities', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', a.id, 'name', a.name, 'icon', a.icon) ORDER BY a.name, a.id)
                    FROM public.amenities a JOIN public.venue_amenities va ON va.amenity_id = a.id
                    WHERE va.venue_id = v.id), '[]'::jsonb),
                'images', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'url', i.image_url, 'altText', i.alt_text) ORDER BY i.sort_order, i.id)
                    FROM public.venue_images i WHERE i.venue_id = v.id), '[]'::jsonb),
                'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', svc.id, 'name', svc.name, 'description', svc.description,
                    'price', svc.price, 'unit', svc.unit, 'active', svc.is_active)
                    ORDER BY svc.name, svc.id)
                    FROM public.services svc WHERE svc.venue_id = v.id), '[]'::jsonb)
            )::text
            FROM public.venues v LEFT JOIN public.profiles p ON p.id = v.host_id
            WHERE v.id = @venueId
            """, new { venueId }, cancellationToken: cancellationToken));
        return json is null ? null : System.Text.Json.JsonSerializer.Deserialize<System.Text.Json.JsonElement>(json);
    }

    public async Task<bool> HasPublishableCourtAsync(Guid venueId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.ExecuteScalarAsync<bool>(new CommandDefinition("""
            SELECT EXISTS (
                SELECT 1 FROM public.courts c
                JOIN public.sports s ON s.id = c.sport_id
                WHERE c.venue_id = @venueId AND c.is_active AND s.is_active
            )
            """, new { venueId }, cancellationToken: cancellationToken));
    }

    public async Task<bool> DeleteVenueAsync(Guid id, Guid hostId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var affected = await connection.ExecuteAsync(new CommandDefinition("""
            DELETE FROM public.venues v
            WHERE v.id = @id AND v.host_id = @hostId
              AND v.status IN ('draft', 'rejected')
              AND NOT EXISTS (SELECT 1 FROM public.courts c WHERE c.venue_id = v.id)
            """, new { id, hostId }, cancellationToken: cancellationToken));
        return affected == 1;
    }

    public async Task<VenueMutationResult?> CreateVenueAsync(Guid hostId, string name, string slug,
        string address, string? district, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VenueMutationResult>(new CommandDefinition($"""
            INSERT INTO public.venues (host_id, name, slug, address, district)
            VALUES (@hostId, @name, @slug, @address, @district)
            ON CONFLICT (slug) DO NOTHING RETURNING {VenueFields}
            """, new { hostId, name, slug, address, district }, cancellationToken: cancellationToken));
    }

    public async Task<VenueMutationResult?> SubmitVenueAsync(Guid id, Guid hostId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VenueMutationResult>(new CommandDefinition($"""
            UPDATE public.venues SET status = 'pending', rejection_reason = NULL
            WHERE id = @id AND host_id = @hostId AND status IN ('draft', 'rejected')
            RETURNING {VenueFields}
            """, new { id, hostId }, cancellationToken: cancellationToken));
    }

    public async Task<VenueMutationResult?> UpdateVenueAsync(Guid id, Guid hostId, string name, string address,
        string? district, string? description, string? coverImage, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VenueMutationResult>(new CommandDefinition($"""
            UPDATE public.venues SET name = @name, address = @address, district = @district,
                description = @description, cover_image = @coverImage
            WHERE id = @id AND host_id = @hostId AND status IN ('draft', 'rejected')
            RETURNING {VenueFields}
            """, new { id, hostId, name, address, district, description, coverImage },
            cancellationToken: cancellationToken));
    }

    public async Task<VenueMutationResult?> SetVenueAvailabilityAsync(Guid id, Guid hostId, bool active,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VenueMutationResult>(new CommandDefinition("""
            UPDATE public.venues
            SET status = CASE WHEN @active THEN 'approved'::public.venue_status
                              ELSE 'suspended'::public.venue_status END
            WHERE id = @id AND host_id = @hostId
              AND status IN ('approved'::public.venue_status, 'suspended'::public.venue_status)
              AND status IS DISTINCT FROM CASE WHEN @active THEN 'approved'::public.venue_status
                                               ELSE 'suspended'::public.venue_status END
            RETURNING id AS "Id", name AS "Name", slug AS "Slug", address AS "Address",
                      district AS "District", status::text AS "Status",
                      rejection_reason AS "RejectionReason"
            """, new { id, hostId, active }, cancellationToken: cancellationToken));
    }

    public async Task<IEnumerable<MonthlyRevenue>> RevenueAsync(Guid? hostId, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<MonthlyRevenue>(new CommandDefinition("""
            WITH months AS (
                SELECT generate_series(
                    date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '5 months',
                    date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh'), interval '1 month'
                ) AS local_month
            ), paid AS (
                SELECT date_trunc('month', p.paid_at AT TIME ZONE 'Asia/Ho_Chi_Minh') AS local_month,
                       sum(p.amount) AS revenue, count(*)::int AS transactions
                FROM public.payments p JOIN public.bookings b ON b.id = p.booking_id
                JOIN public.venues v ON v.id = b.venue_id
                WHERE p.status = 'success' AND p.paid_at IS NOT NULL
                    AND (@hostId::uuid IS NULL OR v.host_id = @hostId)
                    AND p.paid_at >= ((SELECT min(local_month) FROM months) AT TIME ZONE 'Asia/Ho_Chi_Minh')
                GROUP BY 1
            )
            SELECT to_char(m.local_month, 'YYYY-MM') AS Month, COALESCE(p.revenue, 0) AS Revenue,
                   COALESCE(p.transactions, 0) AS Transactions
            FROM months m LEFT JOIN paid p USING (local_month) ORDER BY m.local_month
            """, new { hostId }, cancellationToken: cancellationToken));
    }

    public async Task<VenueMutationResult?> ReviewVenueAsync(Guid id, bool approve, string? reason,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QuerySingleOrDefaultAsync<VenueMutationResult>(new CommandDefinition($"""
            UPDATE public.venues
            SET status = CASE WHEN @approve THEN 'approved'::public.venue_status
                              ELSE 'rejected'::public.venue_status END,
                rejection_reason = CASE WHEN @approve THEN NULL ELSE @reason END
            WHERE id = @id AND status = 'pending' RETURNING {VenueFields}
            """, new { id, approve, reason }, cancellationToken: cancellationToken));
    }
}

public sealed record MonthlyRevenue(string Month, decimal Revenue, int Transactions);
