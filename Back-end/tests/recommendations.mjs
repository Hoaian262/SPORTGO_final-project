// Run with node Back-end/tests/recommendations.mjs. Uses an isolated disposable PostgreSQL.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../SportGo.Api/Recommendations/RecommendationRepository.cs', import.meta.url), 'utf8');
const [, sql, , countSql] = source.split('"""');
const query = sql.replaceAll('@customerId', '$1');
const fixture = `
CREATE TABLE venues AS SELECT id, id AS name, '' AS slug, '' AS address, '' AS ward,
    '' AS district, '' AS city, '' AS cover_image FROM generate_series(1,9) id;
CREATE FUNCTION is_public_venue(int) RETURNS boolean LANGUAGE sql AS 'SELECT $1 <> 9';
CREATE TABLE sports AS SELECT id, true AS is_active FROM generate_series(1,2) id;
CREATE TABLE courts AS SELECT id, id AS venue_id, 100 AS base_price, id <> 8 AS is_active,
    CASE WHEN id IN (4,6) THEN 2 ELSE 1 END AS sport_id FROM venues;
INSERT INTO courts VALUES (10,3,100,true,2);
CREATE TABLE court_slots AS SELECT id, id AS court_id FROM courts;
CREATE TABLE booking_items(booking_id int, slot_id int);
INSERT INTO booking_items VALUES (1,3),(1,3),(2,4),(6,4);
CREATE TABLE bookings(id int, customer_id uuid, venue_id int, created_at int, status text);
CREATE TABLE wishlists(customer_id uuid, venue_id int, created_at int);
CREATE TABLE reviews(venue_id int, rating int, is_visible boolean);
INSERT INTO reviews VALUES (1,5,true),(2,5,true),(2,5,true),(2,1,false),
    (3,4,true),(4,3,true),(5,2,true),(6,1,true),(7,1,true),(8,5,true),(9,5,true);
INSERT INTO bookings VALUES (1,md5('a')::uuid,3,1,'completed'),(2,md5('a')::uuid,4,2,'confirmed'),
    (3,md5('a')::uuid,5,3,'cancelled'),(4,md5('a')::uuid,5,4,'expired'),
    (5,md5('a')::uuid,5,5,'pending_payment'),(6,md5('b')::uuid,4,6,'completed');
INSERT INTO wishlists VALUES (md5('b')::uuid,4,1),(md5('b')::uuid,7,2),(md5('c')::uuid,5,1);
PREPARE recommend(uuid) AS ${query};
EXECUTE recommend(NULL);
EXECUTE recommend(md5('new')::uuid);
EXECUTE recommend(md5('c')::uuid);
EXECUTE recommend(md5('a')::uuid);
EXECUTE recommend(md5('b')::uuid);
INSERT INTO bookings VALUES (7,md5('a')::uuid,3,0,'confirmed');
INSERT INTO booking_items VALUES (7,3);
EXECUTE recommend(md5('a')::uuid);
-- Saving an already booked venue must not duplicate it or override order count.
INSERT INTO wishlists VALUES (md5('a')::uuid,4,9);
EXECUTE recommend(md5('a')::uuid);
INSERT INTO wishlists VALUES (md5('c')::uuid,7,2);
EXECUTE recommend(md5('c')::uuid);
DELETE FROM wishlists WHERE customer_id = md5('b')::uuid AND venue_id = 7;
EXECUTE recommend(md5('b')::uuid);
INSERT INTO wishlists VALUES (md5('b')::uuid,3,3),(md5('b')::uuid,6,4);
EXECUTE recommend(md5('b')::uuid);
UPDATE wishlists SET created_at = 4 WHERE customer_id = md5('b')::uuid AND venue_id = 3;
EXECUTE recommend(md5('b')::uuid);
-- Two reviews beat one. For identical ratings and review counts, more orders win.
UPDATE reviews SET rating = 5 WHERE venue_id = 4;
EXECUTE recommend(NULL);
EXECUTE recommend(md5('new')::uuid);
UPDATE reviews SET is_visible = false WHERE venue_id = 4;
EXECUTE recommend(NULL);
${countSql};
`;
const result = spawnSync('docker', ['run','--rm','-i','--network','none','-e','POSTGRES_HOST_AUTH_METHOD=trust',
    'postgres:17-alpine','sh','-ec',`
    docker-entrypoint.sh postgres >/dev/null 2>&1 &
    until pg_isready -U postgres -h 127.0.0.1 >/dev/null; do sleep 0.2; done
    psql -XqAt -U postgres -v ON_ERROR_STOP=1
    `], {input: fixture.replaceAll('EXECUTE recommend', 'SELECT \'scenario\'; EXECUTE recommend'), encoding:'utf8', timeout:60000});
assert.equal(result.status, 0, result.stderr);
const rows = result.stdout.trim().split(/\r?\n/);
assert.equal(rows.pop(), '7', 'catalog total is independent of recommendations');
const actual = [];
for (const row of rows) {
    if (row === 'scenario') actual.push('');
    else {
        const fields = row.split('|');
        const id = fields[0];
        actual[actual.length - 1] += id;
        // Venue 4 has two customers. Multiple slots on one order at 3 still count once.
        const total = id === '4' ? 2 : id === '3' ? (actual.length >= 6 ? 2 : 1) : 0;
        assert.equal(Number(fields.at(-1)), total, 'global booking count at venue ' + id);
    }
}
const expected = [
    '213456','213456','543216','436215','473621',
    '342157','342157','753421','436215','463215',
    '436215','241356','241356','213567'
];
assert.deepEqual(actual, expected);
console.log(`${expected.length} recommendation scenarios passed`);
