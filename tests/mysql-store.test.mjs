import test from 'node:test';import assert from 'node:assert/strict';
import {prepareSchema,issueInvoice} from '../lib/mysql-store.js';
test('setup rejects other databases before any DDL',async()=>{let count=0;await assert.rejects(prepareSchema({query:async()=>{count++;return [[{db:'another_db'}]]}},'test_MBS'));assert.equal(count,1);});
test('setup creates only MBS tables and does not reset existing series',async()=>{let statements=[];await prepareSchema({query:async s=>{statements.push(s);return [[{db:'test_MBS'}]]},execute:async s=>statements.push(s)},'test_MBS');assert.equal(statements.length,6);assert.ok(statements.slice(1,5).every(s=>s.startsWith('CREATE TABLE IF NOT EXISTS mbs_')));assert.ok(statements[5].startsWith('INSERT IGNORE'));});
test('invoice issuance locks series, writes invoice and increments atomically',async()=>{let steps=[];const c={beginTransaction:async()=>steps.push('begin'),execute:async(s,params)=>{steps.push(s);if(s.includes('SELECT next_number'))return [[{next_number:1}]];if(s.includes('SELECT request_id'))return [[]];if(s.startsWith('INSERT INTO mbs_invoices'))assert.equal(params[1],'MBS/26-27/001');return [[]]},commit:async()=>steps.push('commit'),rollback:async()=>steps.push('rollback'),release:()=>steps.push('release')};const p={fy:'26-27',date:'2026-12-26',total:100};const r=await issueInvoice({getConnection:async()=>c},'fixture',p);assert.equal(r.invoice_number,'MBS/26-27/001');assert.ok(steps.indexOf('commit')>steps.findIndex(s=>s.startsWith('UPDATE mbs_invoice_series')));assert.equal(steps.at(-1),'release')});
test('duplicate request returns identical stored invoice despite JSON key order',async()=>{let steps=[];const c={beginTransaction:async()=>{},execute:async s=>{steps.push(s);if(s.includes('SELECT next_number'))return [[{next_number:2}]];if(s.includes('SELECT request_id'))return [[{invoice_number:'MBS/26-27/001',payload:'{"total":100,"date":"2026-12-26","fy":"26-27"}'}]];return [[]]},commit:async()=>{},rollback:async()=>{},release:()=>{}};const r=await issueInvoice({getConnection:async()=>c},'fixture',{fy:'26-27',date:'2026-12-26',total:100});assert.equal(r.invoice_number,'MBS/26-27/001');assert.ok(!steps.some(s=>s.startsWith('UPDATE')||s.startsWith('INSERT INTO mbs_invoices')));});
test('PIN budget is account-wide: third wrong attempt locks and correct PIN cannot bypass active lock',async()=>{
  const {verifyPinAttempt}=await import('../lib/mysql-store.js');
  let attempts=0,expired=true;
  const conn={beginTransaction:async()=>{},execute:async()=>{},query:async s=>{
    if(s.startsWith('SELECT'))return [[{attempts,expired}]];
    if(s.includes('attempts=1,')){attempts=1;expired=false;}
    if(s.includes('attempts=attempts+1'))attempts++;
    if(s.includes('attempts=0,')){attempts=0;expired=true;}
  },commit:async()=>{},rollback:async()=>{},release:()=>{}};
  const db={getConnection:async()=>conn};
  assert.equal(await verifyPinAttempt(db,false),'invalid');
  assert.equal(await verifyPinAttempt(db,false),'invalid');
  assert.equal(await verifyPinAttempt(db,false),'locked');
  assert.equal(await verifyPinAttempt(db,true),'locked');
  expired=true;
  assert.equal(await verifyPinAttempt(db,true),'ok');
  assert.equal(attempts,0);
});
