import mysql from 'mysql2/promise';
import { randomBytes, createHash } from 'node:crypto';
import { numberFor, fy, today } from '../public/billing-core.js';
export const hash = value => createHash('sha256').update(value).digest('hex');
export const dbReady = env => !!(env.DB_HOST && env.DB_PORT && /^[a-zA-Z0-9_]+_MBS$/.test(env.DB_NAME||'') && env.DB_USER && env.DB_PASSWORD && env.DB_PASSWORD !== 'YOUR_MYSQL_PASSWORD');
let pool;
export function getPool(env=process.env){
  if(!dbReady(env))throw Error('MBS database not configured');
  if(!pool)pool=mysql.createPool({host:env.DB_HOST,port:Number(env.DB_PORT),database:env.DB_NAME,user:env.DB_USER,password:env.DB_PASSWORD,
    ssl:{rejectUnauthorized:true,verifyIdentity:true},connectTimeout:8000,connectionLimit:2,queueLimit:10,dateStrings:true,timezone:'Z',multipleStatements:false});
  return pool;
}
export const ddl = [
  "CREATE TABLE IF NOT EXISTS mbs_invoice_series (fy CHAR(5) PRIMARY KEY, next_number INT UNSIGNED NOT NULL) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS mbs_invoices (request_id CHAR(36) PRIMARY KEY, invoice_number VARCHAR(16) NOT NULL UNIQUE, invoice_date DATE NOT NULL, fy CHAR(5) NOT NULL, payload JSON NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX (created_at)) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS mbs_sessions (token_hash CHAR(64) PRIMARY KEY, expires_at DATETIME NOT NULL, INDEX (expires_at)) ENGINE=InnoDB",
  "CREATE TABLE IF NOT EXISTS mbs_login_limit (id TINYINT UNSIGNED PRIMARY KEY, attempts INT UNSIGNED NOT NULL, window_until DATETIME NOT NULL) ENGINE=InnoDB"
];
export async function prepareSchema(connection,expectedDb) {
  const [[row]]=await connection.query('SELECT DATABASE() AS db');
  if(!/^[a-zA-Z0-9_]+_MBS$/.test(expectedDb||'')||row?.db!==expectedDb)throw Error('Unexpected database');
  for(const sql of ddl)await connection.query(sql);
  await connection.execute("INSERT IGNORE INTO mbs_invoice_series (fy,next_number) VALUES (?,1)",[fy(today())]);
}
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
function normalize(r){return {...r,payload:typeof r.payload==='string'?JSON.parse(r.payload):r.payload}}
export async function listInvoices(db){
  const [rows]=await db.query('SELECT request_id,invoice_number,invoice_date,fy,payload,created_at FROM mbs_invoices ORDER BY created_at DESC,invoice_number DESC LIMIT 500');
  const [series]=await db.execute('SELECT next_number FROM mbs_invoice_series WHERE fy=?',[fy(today())]);
  return {invoices:rows.map(normalize),next:series[0]?.next_number??1,fy:fy(today())};
}
export async function issueInvoice(db,id,p){
  const conn=await db.getConnection();
  try{
    await conn.beginTransaction();
    await conn.execute('INSERT IGNORE INTO mbs_invoice_series (fy,next_number) VALUES (?,1)',[p.fy]);
    const [[series]]=await conn.execute('SELECT next_number FROM mbs_invoice_series WHERE fy=? FOR UPDATE',[p.fy]);
    const [existing]=await conn.execute('SELECT request_id,invoice_number,invoice_date,fy,payload,created_at FROM mbs_invoices WHERE request_id=? FOR UPDATE',[id]);
    if(existing.length){const r=normalize(existing[0]);if(JSON.stringify(stable(r.payload))!==JSON.stringify(stable(p)))throw Error('Request payload changed');await conn.commit();return r;}
    const invoice_number=numberFor(p.date,series.next_number);
    await conn.execute('INSERT INTO mbs_invoices (request_id,invoice_number,invoice_date,fy,payload) VALUES (?,?,?,?,?)',[id,invoice_number,p.date,p.fy,JSON.stringify(p)]);
    await conn.execute('UPDATE mbs_invoice_series SET next_number=next_number+1 WHERE fy=?',[p.fy]);
    await conn.commit();return {request_id:id,invoice_number,invoice_date:p.date,fy:p.fy,payload:p};
  }catch(e){await conn.rollback();throw e}finally{conn.release()}
}
// Single-owner PIN budget is shared across instances and IPs. Only failed
// attempts count; a correct PIN cannot bypass an active lock.
export async function verifyPinAttempt(db,matched){
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    await c.execute('INSERT IGNORE INTO mbs_login_limit (id,attempts,window_until) VALUES (1,0,UTC_TIMESTAMP())');
    const [[r]]=await c.query('SELECT attempts, window_until <= UTC_TIMESTAMP() AS expired FROM mbs_login_limit WHERE id=1 FOR UPDATE');
    const failed=r.expired?0:Number(r.attempts);
    if(failed>=3){await c.commit();return 'locked';}
    if(matched){
      await c.query('UPDATE mbs_login_limit SET attempts=0,window_until=UTC_TIMESTAMP() WHERE id=1');
      await c.commit();return 'ok';
    }
    if(failed===0)await c.query('UPDATE mbs_login_limit SET attempts=1,window_until=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 24 HOUR) WHERE id=1');
    else await c.query('UPDATE mbs_login_limit SET attempts=attempts+1 WHERE id=1');
    await c.commit();return failed+1>=3?'locked':'invalid';
  }catch(e){await c.rollback();throw e}finally{c.release()}
}
export async function newSession(db){
  const token=randomBytes(32).toString('hex');
  await db.query('DELETE FROM mbs_sessions WHERE expires_at<=UTC_TIMESTAMP()');
  await db.execute('INSERT INTO mbs_sessions (token_hash,expires_at) VALUES (?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))',[hash(token)]);
  return token;
}
export async function authorized(db,token){
  if(!/^[a-f0-9]{64}$/.test(token))return false;
  const [rows]=await db.execute('SELECT 1 FROM mbs_sessions WHERE token_hash=? AND expires_at>UTC_TIMESTAMP()',[hash(token)]);
  return rows.length===1;
}
export async function revoke(db,token){if(/^[a-f0-9]{64}$/.test(token))await db.execute('DELETE FROM mbs_sessions WHERE token_hash=?',[hash(token)]);}
