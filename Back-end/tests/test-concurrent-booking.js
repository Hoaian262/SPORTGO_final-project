const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { Client } = require('pg');
const dotenv = require('dotenv');

const backend = path.resolve(__dirname, '..');
const { DATABASE_URL } = dotenv.parse(readFileSync(path.join(backend, '.env')));
const ca = readFileSync(path.join(backend, 'certs', 'prod-ca-2021.crt'));
const slotId = randomUUID();
const testMarker = `TC16-${slotId}`;
const testEmails = ['customer01@sportgo.test', 'customer02@sportgo.test'];

function session() {
    const uri = new URL(DATABASE_URL);
    // pg can override the explicit TLS settings with SSL parameters in the URI.
    uri.search = '';
    return new Client({
        connectionString: uri.toString(),
        ssl: { ca, rejectUnauthorized: true },
        connectionTimeoutMillis: 8000,
        statement_timeout: 12000
    });
}

async function createBooking(client, customer, venueId) {
    const result = await client.query(
        'SELECT public.create_booking($1, $2, $3, $4, $5, $6, $7) AS booking',
        [customer.id, venueId, [slotId], 'SportGo TC16', '0900000000', customer.email, testMarker]
    );
    return result.rows[0].booking;
}

async function observeBlocking(client, blockingPid, waitingPid) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
        const { rows } = await client.query(
            'SELECT $1::int = ANY(pg_blocking_pids($2)) AS blocked',
            [blockingPid, waitingPid]
        );
        if (rows[0].blocked) {
            return;
        }
        await delay(100);
    }
    throw new Error('TC16_LOCK_WAIT_NOT_OBSERVED');
}

async function cleanup(client) {
    await client.query('BEGIN');
    try {
        await client.query(`
            DELETE FROM public.booking_items i USING public.bookings b
            WHERE i.booking_id = b.id AND i.slot_id = $1 AND b.customer_note = $2
            `, [slotId, testMarker]);
        await client.query(
            'DELETE FROM public.bookings WHERE customer_note = $1',
            [testMarker]
        );
        const result = await client.query(`
            DELETE FROM public.court_slots s
            WHERE s.id = $1 AND NOT EXISTS (
                SELECT 1 FROM public.cart_items i WHERE i.slot_id = s.id
            )
            `, [slotId]);
        assert.equal(result.rowCount, 1, 'TC16_TEST_SLOT_CLEANUP_FAILED');
        await client.query('COMMIT');
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    }
}

async function run() {
    const a = session();
    const b = session();
    let createdSlot = false;
    let requestB;
    try {
        await a.connect();
        await b.connect();
        const pidA = (await a.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        const pidB = (await b.query('SELECT pg_backend_pid() AS pid')).rows[0].pid;
        assert.notEqual(pidA, pidB, 'TC16_REQUIRES_TWO_SESSIONS');

        const customers = (await a.query(`
            SELECT p.id, u.email FROM public.profiles p JOIN auth.users u ON u.id = p.id
            WHERE p.role = 'customer' AND p.is_active AND u.email = ANY($1)
            ORDER BY u.email
            `, [testEmails])).rows;
        assert.equal(customers.length, 2, 'TC16_REQUIRES_TWO_ACTIVE_TEST_CUSTOMERS');

        const { rows: [fixture] } = await a.query(`
            WITH candidate AS (
                SELECT c.id, c.venue_id,
                       GREATEST(clock_timestamp() + interval '90 days',
                                max(cs.end_at) + interval '1 hour') AS start_at
                FROM public.courts c
                JOIN public.sports s ON s.id = c.sport_id
                LEFT JOIN public.court_slots cs ON cs.court_id = c.id
                WHERE c.is_active AND s.is_active AND public.is_public_venue(c.venue_id)
                GROUP BY c.id, c.venue_id
                ORDER BY c.id LIMIT 1
            ), inserted AS (
                INSERT INTO public.court_slots (id, court_id, start_at, end_at, price, status)
                SELECT $1, id, start_at, start_at + interval '1 hour', 100000, 'available'
                FROM candidate RETURNING id
            )
            SELECT candidate.venue_id FROM candidate CROSS JOIN inserted
            `, [slotId]);
        assert.ok(fixture, 'TC16_NO_ELIGIBLE_COURT');
        createdSlot = true;

        await a.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        const winner = await createBooking(a, customers[0], fixture.venue_id);
        assert.equal(winner.status, 'pending_payment');
        await b.query('BEGIN ISOLATION LEVEL READ COMMITTED');
        requestB = createBooking(b, customers[1], fixture.venue_id).then(
            () => null, error => error
        );
        await observeBlocking(a, pidA, pidB);
        console.log(`TC16 pg_blocking_pids(${pidB}) contains ${pidA}`);
        await a.query('COMMIT');
        const rejected = await requestB;
        assert.equal(rejected?.code, 'P0001');
        // This function raises SLOT_NOT_AVAILABLE after the concurrent writer commits.
        if (rejected?.message !== 'SLOT_NOT_AVAILABLE') {
            throw new Error('TC16_UNEXPECTED_BOOKING_REJECTION');
        }
        await b.query('ROLLBACK');
        const { rows } = await a.query(`
            SELECT b.id, b.status FROM public.booking_items i
            JOIN public.bookings b ON b.id = i.booking_id WHERE i.slot_id = $1
            `, [slotId]);
        assert.deepEqual(rows, [{ id: winner.booking_id, status: 'pending_payment' }]);
        console.log('TC16 B rejected with SLOT_NOT_AVAILABLE, one pending booking');
    } finally {
        try {
            if (createdSlot) {
                await a.query('ROLLBACK');
                await requestB;
                await b.query('ROLLBACK');
                await cleanup(a);
                console.log('TC16 fixture cleanup committed');
            }
        } finally {
            await Promise.allSettled([a.end(), b.end()]);
        }
    }
}

run().then(
    () => console.log('TC16 PASS'),
    error => {
        const reason = error.code ?? (error.message.startsWith('TC16_') ? error.message : error.name);
        console.error('TC16 FAIL', reason, 'fixture ID', slotId);
        process.exitCode = 1;
    }
);
