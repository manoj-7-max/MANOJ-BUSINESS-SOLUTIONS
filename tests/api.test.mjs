import test from 'node:test';import assert from 'node:assert/strict';import handler from '../api/mbs-billing.js';
const res=()=>({code:200,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(x){this.body=x;return this}});
const cfg=()=>Object.assign(process.env,{MBS_SUPABASE_URL:'https://test.example',MBS_SUPABASE_ANON_KEY:'test-anon',MBS_SUPABASE_SERVICE_ROLE_KEY:'test-service',MBS_ADMIN_EMAIL:'staff@example.com',MBS_ALLOWED_ORIGIN:'https://test.example',MBS_SELLER_GSTIN:'33AAAAA0000A1Z1',MBS_SELLER_ADDRESS:'Test address'});
test('unconfigured service fails closed',async()=>{delete process.env.MBS_SUPABASE_URL;let r=res();await handler({method:'GET',headers:{}},r);assert.equal(r.code,503)});
test('reject unauthenticated data access',async()=>{cfg();let r=res();await handler({method:'GET',headers:{}},r);assert.equal(r.code,401)});
test('reject cross-origin action',async()=>{cfg();let r=res();await handler({method:'POST',headers:{origin:'https://evil.example'},body:{action:'issue'}},r);assert.equal(r.code,403)});
test('reject email outside owner allowlist',async()=>{cfg();let r=res();await handler({method:'POST',headers:{origin:'https://test.example'},body:{action:'login',email:'other@example.com',password:'abc'}},r);assert.equal(r.code,401)});
