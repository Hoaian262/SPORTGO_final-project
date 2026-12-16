using System.Text.Json;
using Dapper;
using SportGo.Api.Data;

namespace SportGo.Api.Repositories;

public sealed record Sport(long Id, string Name, string Slug, string? IconUrl);
public sealed record CatalogAmenity(long Id, string Name, string? Icon);
public sealed record VenueSummary(Guid Id, string Name, string Slug, string Address, string? Ward,
    string? District, string? City, string? CoverImage, decimal MinimumPrice,
    decimal? AverageRating, int ReviewCount, long BookingCount);
public sealed record Slot(Guid Id, DateTime StartAt, DateTime EndAt, decimal Price, string Status);
public sealed record VenueSearch(string? Search, long? SportId, string? City, string[] DistrictTerms,
    decimal? MinPrice, decimal? MaxPrice, bool? Indoor, long[] AmenityIds,
    string[] RatingBands, string Sort, int Page, int PageSize, DateTime? Date = null);

public sealed class CatalogRepository(DbConnectionFactory database)
{
    // Both search and the slot picker use cs for the candidate court slot.
    private const string Occupied = """
        EXISTS (
            SELECT 1 FROM public.booking_items bi
            JOIN public.bookings b ON b.id = bi.booking_id
            WHERE bi.slot_id = cs.id
              AND (b.status::text IN ('confirmed', 'completed')
                   OR (b.status::text = 'pending_payment' AND b.expires_at > now()))
        )
        """;

    private const string UpcomingOnDate = """
        cs.start_at > now()
        AND cs.start_at >= (@date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
        AND cs.start_at < ((@date::date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
        """;

    public async Task<IEnumerable<Sport>> GetSportsAsync(CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<Sport>(new CommandDefinition("""
            SELECT id, name, slug, icon_url AS IconUrl FROM public.sports
            WHERE is_active ORDER BY name, id
            """, cancellationToken: cancellationToken));
    }

    public async Task<IEnumerable<CatalogAmenity>> GetAmenitiesAsync(CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<CatalogAmenity>(new CommandDefinition("""
            SELECT id, name, icon FROM public.amenities ORDER BY name, id
            """, cancellationToken: cancellationToken));
    }

    public async Task<(IEnumerable<VenueSummary> Items, int Total)> SearchAsync(VenueSearch search,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        const string matches = $"""
            FROM public.venues v
            JOIN LATERAL (
                SELECT min(c.base_price) AS minimum_price
                FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
                WHERE c.venue_id = v.id AND c.is_active AND s.is_active
                  AND (@SportId::bigint IS NULL OR c.sport_id = @SportId)
                  AND (@MinPrice::numeric IS NULL OR c.base_price >= @MinPrice)
                  AND (@MaxPrice::numeric IS NULL OR c.base_price <= @MaxPrice)
                  AND (@Indoor::bool IS NULL OR c.is_indoor = @Indoor)
                  AND (@Date::date IS NULL OR EXISTS (
                      SELECT 1 FROM public.court_slots cs
                      WHERE cs.court_id = c.id AND cs.status = 'available'
                        AND {UpcomingOnDate} AND NOT {Occupied}
                  ))
            ) matching ON matching.minimum_price IS NOT NULL
            LEFT JOIN LATERAL (
                SELECT avg(r.rating)::numeric AS average_rating, count(*)::int AS review_count
                FROM public.reviews r
                WHERE r.venue_id = v.id AND r.is_visible
            ) rating ON TRUE
            WHERE public.is_public_venue(v.id)
              AND (NULLIF(trim(@Search), '') IS NULL OR EXISTS (
                    SELECT 1 FROM regexp_split_to_table(lower(trim(@Search)), '\s+') AS keyword(value)
                    WHERE length(keyword.value) >= 2
                      AND strpos(lower(v.name || ' ' || v.address), keyword.value) > 0))
              AND (@City::text IS NULL OR lower(v.city) = lower(@City) OR
                   (@City = 'hcm' AND (v.city ILIKE '%hồ chí minh%' OR v.city ILIKE '%hcm%')))
              AND (cardinality(@DistrictTerms::text[]) = 0 OR EXISTS (
                    SELECT 1 FROM unnest(@DistrictTerms) AS term(value)
                    WHERE lower(coalesce(v.district, '')) LIKE '%' || lower(term.value) || '%'
                       OR lower(coalesce(v.ward, '')) LIKE '%' || lower(term.value) || '%'
                       OR lower(coalesce(v.address, '')) LIKE '%' || lower(term.value) || '%'))
              AND (cardinality(@AmenityIds::bigint[]) = 0 OR NOT EXISTS (
                    SELECT 1 FROM unnest(@AmenityIds) AS requested(id)
                    WHERE NOT EXISTS (SELECT 1 FROM public.venue_amenities a
                                      WHERE a.venue_id = v.id AND a.amenity_id = requested.id)))
              AND (cardinality(@RatingBands::text[]) = 0 OR EXISTS (
                    SELECT 1 FROM public.reviews r WHERE r.venue_id = v.id AND r.is_visible
                    GROUP BY r.venue_id
                    HAVING ('5' = ANY(@RatingBands) AND avg(r.rating) >= 5)
                        OR ('4' = ANY(@RatingBands) AND avg(r.rating) >= 4 AND avg(r.rating) < 5)
                        OR ('3' = ANY(@RatingBands) AND avg(r.rating) < 4)))
            """;
        var sql = $"""
            SELECT v.id, v.name, v.slug, v.address, v.ward, v.district, v.city,
                   v.cover_image AS CoverImage, matching.minimum_price AS MinimumPrice,
                   rating.average_rating AS AverageRating, rating.review_count AS ReviewCount,
                   (SELECT count(*) FROM public.bookings b WHERE b.venue_id = v.id
                    AND b.status IN ('confirmed', 'completed')) AS BookingCount
            {matches}
            ORDER BY CASE WHEN @Search::text IS NOT NULL AND
                                    strpos(lower(v.name), lower(trim(@Search))) > 0 THEN 0 ELSE 1 END,
                     CASE WHEN @Sort = 'price-asc' THEN matching.minimum_price END ASC,
                     CASE WHEN @Sort = 'price-desc' THEN matching.minimum_price END DESC,
                     v.name, v.id
            LIMIT @PageSize OFFSET ((@Page - 1) * @PageSize);
            SELECT COUNT(*)::int {matches};
            """;
        await using var transaction = await connection.BeginTransactionAsync(
            System.Data.IsolationLevel.RepeatableRead, cancellationToken);
        using var result = await connection.QueryMultipleAsync(
            new CommandDefinition(sql, search, transaction, cancellationToken: cancellationToken));
        var venues = await result.ReadAsync<VenueSummary>();
        var total = await result.ReadSingleAsync<int>();
        await transaction.CommitAsync(cancellationToken);
        return (venues, total);
    }

    public async Task<JsonElement?> FindVenueAsync(Guid id, CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        var json = await connection.ExecuteScalarAsync<string>(new CommandDefinition("""
            SELECT jsonb_build_object(
                'id', v.id, 'name', v.name, 'slug', v.slug, 'description', v.description,
                'address', v.address, 'ward', v.ward, 'district', v.district, 'city', v.city,
                'coverImage', v.cover_image, 'phone', v.phone,
                'latitude', v.latitude, 'longitude', v.longitude,
                'bookingCount', (SELECT count(*) FROM public.bookings b WHERE b.venue_id = v.id
                                 AND b.status IN ('confirmed', 'completed')),
                'courts', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', c.id, 'name', c.name, 'sportId', c.sport_id, 'sport', s.name,
                    'description', c.description, 'surfaceType', c.surface_type,
                    'indoor', c.is_indoor, 'capacity', c.capacity, 'basePrice', c.base_price,
                    'pricingRules', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                        'id', p.id, 'name', p.name, 'dayOfWeek', p.day_of_week,
                        'startTime', p.start_time, 'endTime', p.end_time,
                        'pricePerHour', p.price_per_hour, 'priority', p.priority,
                        'effectiveFrom', p.effective_from, 'effectiveTo', p.effective_to
                    ) ORDER BY p.priority DESC, p.start_time, p.name, p.id)
                        FROM public.pricing_rules p
                        WHERE p.court_id = c.id AND p.is_active
                          AND (p.effective_from IS NULL OR p.effective_from <= CURRENT_DATE)
                          AND (p.effective_to IS NULL OR p.effective_to >= CURRENT_DATE)), '[]'::jsonb)
                ) ORDER BY c.name, c.id)
                    FROM public.courts c JOIN public.sports s ON s.id = c.sport_id
                    WHERE c.venue_id = v.id AND c.is_active AND s.is_active), '[]'::jsonb),
                'amenities', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', a.id, 'name', a.name, 'icon', a.icon) ORDER BY a.name, a.id)
                    FROM public.amenities a JOIN public.venue_amenities va ON va.amenity_id = a.id
                    WHERE va.venue_id = v.id), '[]'::jsonb),
                'images', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'url', i.image_url, 'altText', i.alt_text) ORDER BY i.sort_order, i.id)
                    FROM public.venue_images i WHERE i.venue_id = v.id), '[]'::jsonb),
                'services', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                    'id', s.id, 'name', s.name, 'description', s.description,
                    'imageUrl', s.image_url, 'price', s.price, 'unit', s.unit) ORDER BY s.name, s.id)
                    FROM public.services s WHERE s.venue_id = v.id AND s.is_active), '[]'::jsonb),
                'reviews', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."createdAt" DESC, r.id)
                    FROM (SELECT id, rating, comment, host_reply AS "hostReply", created_at AS "createdAt"
                          FROM public.reviews WHERE venue_id = v.id AND is_visible
                          ORDER BY created_at DESC, id LIMIT 20) r), '[]'::jsonb)
            )::text
            FROM public.venues v WHERE v.id = @id AND public.is_public_venue(v.id)
            """, new { id }, cancellationToken: cancellationToken));
        return json is null ? null : JsonSerializer.Deserialize<JsonElement>(json);
    }

    public async Task<IEnumerable<Slot>> GetSlotsAsync(Guid id, DateOnly date, bool includeUnavailable,
        CancellationToken cancellationToken)
    {
        await using var connection = await database.CreateConnectionAsync(cancellationToken);
        return await connection.QueryAsync<Slot>(new CommandDefinition($"""
            WITH slot_availability AS (
                SELECT cs.id, cs.court_id, cs.start_at, cs.end_at, cs.price,
                       CASE
                           WHEN cs.status::text = 'available' AND {Occupied} THEN 'booked'
                           ELSE cs.status::text
                       END AS status
                FROM public.court_slots cs
                WHERE cs.court_id = @id AND {UpcomingOnDate}
            )
            SELECT slot.id, slot.start_at AS StartAt, slot.end_at AS EndAt,
                   slot.price, slot.status AS Status
            FROM slot_availability slot
            JOIN public.courts c ON c.id = slot.court_id
            JOIN public.sports s ON s.id = c.sport_id
            WHERE c.id = @id AND c.is_active AND s.is_active AND public.is_public_venue(c.venue_id)
              AND (@includeUnavailable OR slot.status = 'available')
            ORDER BY slot.start_at, slot.id
            """, new { id, date = date.ToDateTime(TimeOnly.MinValue), includeUnavailable },
            cancellationToken: cancellationToken));
    }
}
