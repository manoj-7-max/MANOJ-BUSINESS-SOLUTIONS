import test from 'node:test';import assert from 'node:assert/strict';
import {setupIssues,billingConfig} from '../lib/billing-config.js';
const env={VERCEL_ENV:'production',DB_HOST:'db.example',DB_PORT:'3306',DB_NAME:'fixture_MBS',DB_USER:'fixture',DB_PASSWORD:'private-fixture',MBS_ADMIN_PASSWORD:'0582',MBS_SELLER_GSTIN:' 33aaaaa0000a1z1 ',MBS_SELLER_ADDRESS:'Test address'};
test('normalized GSTIN and production config pass',()=>{assert.deepEqual(setupIssues(env),[]);assert.equal(billingConfig(env).seller.gstin,'33AAAAA0000A1Z1')});
test('diagnostic is field names only, never values',()=>{assert.deepEqual(setupIssues({...env,MBS_ADMIN_PASSWORD:'short',MBS_SELLER_ADDRESS:''}),['MBS_ADMIN_PASSWORD','MBS_SELLER_ADDRESS'])});
test('production remains locked in preview even with credentials',()=>{assert.deepEqual(setupIssues({...env,VERCEL_ENV:'preview',VERCEL_TARGET_ENV:'production'}),['ENV_NOT_PRODUCTION'])});
test('system target env fallback works only for production',()=>{assert.deepEqual(setupIssues({...env,VERCEL_ENV:undefined,VERCEL_TARGET_ENV:'production'}),[])});
test('PIN requires exactly four numeric digits and preserves leading zero',()=>{
  assert.deepEqual(setupIssues({...env,MBS_ADMIN_PASSWORD:'0582'}),[]);
  for(const password of ['123','12345','abcd',' 1234','1234 '])assert.ok(setupIssues({...env,MBS_ADMIN_PASSWORD:password}).includes('MBS_ADMIN_PASSWORD'));
});
