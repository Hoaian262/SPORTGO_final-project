require('dotenv').config();

const { Client } = require('pg');

async function testConnection() {
    if (!process.env.DATABASE_URL) {
        console.error('DATABASE_URL is missing');
        process.exitCode = 1;
        return;
    }

    const client = new Client({
        connectionString: process.env.DATABASE_URL,
        ssl: {
            rejectUnauthorized: true
        },
        connectionTimeoutMillis: 10000
    });

    try {
        console.log('Connecting to Supabase...');

        await client.connect();

        console.log('DATABASE CONNECTION: SUCCESS');

        const result = await client.query(`
            SELECT
                current_database() AS database_name,
                current_user AS database_user,
                pg_backend_pid() AS session_pid,
                NOW() AS server_time
        `);

        console.table(result.rows);

        const tables = await client.query(`
            SELECT COUNT(*)::int AS total_tables
            FROM information_schema.tables
            WHERE table_schema = 'public'
              AND table_type = 'BASE TABLE'
        `);

        console.log(
            'Total public tables:',
            tables.rows[0].total_tables
        );

        console.log('DATABASE TEST: PASSED');

    } catch (error) {
        console.error('DATABASE TEST: FAILED');
        console.error('Error code:', error.code);
        console.error('Error message:', error.message);
        process.exitCode = 1;

    } finally {
        await client.end();
    }
}

testConnection();
