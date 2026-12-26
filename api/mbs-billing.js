import { timingSafeEqual } from 'node:crypto';
import { billingConfig,setupIssues } from '../lib/billing-config.js';
import { dbError } from '../lib/db-error.js';
import { input,payload } from '../lib/invoice-payload.js';
import { getPool,hash,verifyPinAttempt,newSession,authorized,revoke,listInvoices,issueInvoice } from '../lib/mysql-store.js';
const cookie=(token,age)=>'mbs_session='+token+'; Path=/api/mbs-billing; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
const reqcookie=req=>(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('mbs_session='))?.slice(12)||'';
const equal=(a,b)=>timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));
export function createHandler({getDb=getPool,env=process.env,getConfig=()=>billingConfig(env)}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const send=(status,body)=>res.status(status).json(body), c=getConfig();
  const issues=setupIssues(env,c);if(issues.length){
    if(!issues.includes('ENV_NOT_PRODUCTION'))console.warn('MBS configuration pending: '+issues.join(', '));
    return send(503,{error:'Billing setup pending. Check: '+issues.join(', ')});
  }
  if(!['GET','POST'].includes(req.method))return send(405,{error:'Method not allowed'});
  if(req.method==='POST'&&req.headers.origin!==c.origin)return send(403,{error:'Origin not allowed'});
  try{
    let body=req.body||{};if(typeof body==='string')body=JSON.parse(body);const action=req.method==='GET'?'list':body.action;
    if(action==='login'){
      const email=input(body.email,254).toLowerCase(),password=typeof body.password==='string'?body.password.slice(0,256):'';
      if(email!==c.email)return send(401,{error:'Invalid credentials'});
      if(!/^\d{4}$/.test(password))return send(400,{error:'Enter exactly four digits.'});
      const db=getDb(env);
      const result=await verifyPinAttempt(db,equal(password,c.password));
      if(result==='locked')return send(429,{error:'Too many incorrect PIN attempts. Try again after 24 hours.'});
      if(result!=='ok')return send(401,{error:'Invalid PIN'});
      res.setHeader('Set-Cookie',cookie(await newSession(db),1800));return send(200,{seller:c.seller});
    }
    const token=reqcookie(req);
    if(action==='logout'){if(token)await revoke(getDb(env),token);res.setHeader('Set-Cookie',cookie('',0));return send(200,{ok:true});}
    if(!/^[a-f0-9]{64}$/.test(token))return send(401,{error:'Please sign in'});
    const db=getDb(env);if(!await authorized(db,token))return send(401,{error:'Please sign in'});
    if(action==='list')return send(200,{...await listInvoices(db),seller:c.seller});
    if(action==='issue'){
      const id=input(body.requestId,36);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return send(400,{error:'Invalid request ID'});
      let p;try{p=payload(c,body)}catch(e){return send(400,{error:e.message})}
      return send(200,{invoice:await issueInvoice(db,id,p)});
    }
    return send(400,{error:'Unsupported action'});
  }catch(e){const code=dbError(e);console.warn('MBS billing: '+code);return send(503,{error:'Billing unavailable ('+code+'). If issuing an invoice, retry with the same request.'})}
 }
}
export default createHandler();
