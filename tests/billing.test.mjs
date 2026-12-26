import test from 'node:test';import assert from 'node:assert/strict';import {calc,numberFor,fy} from '../public/billing-core.js';
const item=(rate,gst='18',mode='inclusive',qty='500')=>({qty,rate,gst,mode})
test('740 inclusive GST',()=>{let r=calc([item('1.48')],true);assert.equal(r.taxable,62712);assert.equal(r.cgst,5644);assert.equal(r.sgst,5644);assert.equal(r.total,74000)});
test('1000 inclusive GST',()=>{let r=calc([item('2')],true);assert.equal(r.taxable,84746);assert.equal(r.cgst,7627);assert.equal(r.sgst,7627);assert.equal(r.total,100000)});
test('exclusive GST and inter-state',()=>{let r=calc([item('2','18','exclusive')],false);assert.equal(r.taxable,100000);assert.equal(r.igst,18000);assert.equal(r.cgst,0);assert.equal(r.total,118000)});
test('financial year numbering',()=>{assert.equal(numberFor('2026-12-26',1),'MBS/26-27/001');assert.equal(fy('2027-03-31'),'26-27');assert.equal(fy('2027-04-01'),'27-28');assert.equal(numberFor('2027-04-01',1000),'MBS/27-28/1000')});
test('reject invalid quantity, rate and modes',()=>{assert.throws(()=>calc([item('-1')],true));assert.throws(()=>calc([item('1','18','invalid')],true));assert.throws(()=>calc([item('1','18','inclusive','0')],true))});
test('rounding reconciles gross',()=>{let r=calc([item('0.03','18','inclusive','1')],true);assert.equal(r.total,r.taxable+r.cgst+r.sgst+r.igst+r.roundoff);assert.equal(r.total,3)});
