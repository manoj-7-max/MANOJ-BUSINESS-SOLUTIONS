import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMysql } from '../scripts/check-mysql.mjs';
const env={DB_HOST:'db.example.test',DB_PORT:'3306',DB_NAME:'mbs_test',DB_USER:'test',DB_PASSWORD:'fixture-only'};
test('missing configuration fails without network access', async()=>{
  assert.deepEqual(await checkMysql({...env,DB_PASSWORD:''},()=>assert.fail()),{ok:false,reason:'MISSING_CONFIG',missing:['DB_PASSWORD']});
});
test('read-only TLS verification checks exact selected database and closes connection',async()=>{
  let destroyed=false;
  const result=await checkMysql(env,async options=>{
    assert.equal(options.ssl.rejectUnauthorized,true);
    assert.equal(options.ssl.verifyIdentity,true);
    assert.equal(options.multipleStatements,false);
    return {query: async statement=>{assert.equal(statement.sql,'SELECT 1 AS ok, DATABASE() AS db');return [[{ok:1,db:'mbs_test'}]]},destroy:()=>{destroyed=true}};
  });
  assert.deepEqual(result,{ok:true});assert.equal(destroyed,true);
});
test('unexpected database rejected',async()=>{
  assert.deepEqual(await checkMysql(env,async()=>({query:async()=>[[{ok:1,db:'other'}]],destroy(){}})),{ok:false,reason:'UNEXPECTED_DATABASE'});
});
test('connection failure never returns raw error or credentials',async()=>{
  assert.deepEqual(await checkMysql(env,async()=>{throw Object.assign(new Error('fixture-only'),{code:'ER_ACCESS_DENIED_ERROR'})}),{ok:false,reason:'ER_ACCESS_DENIED_ERROR'});
});
