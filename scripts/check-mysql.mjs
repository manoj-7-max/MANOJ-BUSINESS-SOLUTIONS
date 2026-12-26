import { pathToFileURL } from 'node:url';

export async function checkMysql(env, connect) {
  const keys = ['DB_HOST','DB_PORT','DB_NAME','DB_USER','DB_PASSWORD'];
  const missing = keys.filter(k => !env[k] || (k === 'DB_PASSWORD' && env[k] === 'YOUR_MYSQL_PASSWORD'));
  if (missing.length) return { ok: false, reason: 'MISSING_CONFIG', missing };
  if (!/^[a-z0-9.-]+$/i.test(env.DB_HOST) || !/^\d+$/.test(env.DB_PORT) || +env.DB_PORT < 1 || +env.DB_PORT > 65535)
    return { ok: false, reason: 'INVALID_HOST_OR_PORT' };
  let connection;
  try {
    connection = await connect({ host: env.DB_HOST, port: +env.DB_PORT, database: env.DB_NAME,
      user: env.DB_USER, password: env.DB_PASSWORD, connectTimeout: 8000,
      ssl: { rejectUnauthorized: true, verifyIdentity: true }, multipleStatements: false });
    const [rows] = await connection.query({ sql: 'SELECT 1 AS ok, DATABASE() AS db', timeout: 4000 });
    if (rows?.[0]?.ok !== 1 || rows?.[0]?.db !== env.DB_NAME) return { ok:false, reason:'UNEXPECTED_DATABASE' };
    return { ok: true };
  } catch (err) {
    const code = String(err?.code || '');
    const categories = ['ER_ACCESS_DENIED_ERROR','ER_DBACCESS_DENIED_ERROR','ER_BAD_DB_ERROR','ER_HOST_NOT_PRIVILEGED','ETIMEDOUT','ECONNREFUSED','ENOTFOUND','EAI_AGAIN','ECONNRESET','HANDSHAKE_SSL_ERROR','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','PROTOCOL_SEQUENCE_TIMEOUT'];
    return { ok:false, reason: categories.includes(code) ? code : 'MYSQL_CONNECTION_FAILED' };
  } finally {
    if (connection) connection.destroy();
  }
}

async function main() {
  if (process.argv.includes('--production-only') && process.env.VERCEL_ENV !== 'production') {
    console.log('MBS MySQL verification skipped (production credentials only).');
    return;
  }
  const { default: mysql } = await import('mysql2/promise');
  const result = await checkMysql(process.env, mysql.createConnection);
  console.log('MBS MySQL read-only TLS verification: ' + (result.ok ? 'PASS' : 'FAIL ' + result.reason + (result.missing ? ' (' + result.missing.join(', ') + ')' : '')));
  if (!result.ok) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
