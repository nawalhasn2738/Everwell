import pg from 'pg';
export function createPool(connectionString) {
  return new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 });
}

export async function assertRuntimeRole(pool) {
  const { rows: [role] } = await pool.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user');
  if (!role || role.rolsuper || role.rolbypassrls) {
    throw new Error('Runtime database role must not be a superuser or bypass RLS. Use the app/worker role, not the migration owner.');
  }
}

// Every tenant operation runs in a transaction with a transaction-local RLS context.
export async function withTenant(pool, companyId, operation) {
  if (!companyId) throw new Error('Tenant context required');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (pool.tenantTimeouts) await client.query("SELECT set_config('statement_timeout','30000',true),set_config('lock_timeout','5000',true),set_config('idle_in_transaction_session_timeout','60000',true)");
    await client.query("SELECT set_config('app.company_id', $1, true)", [companyId]);
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
