import {gstin} from '../public/billing-core.js';
export function production(env){return (env.VERCEL_ENV||env.VERCEL_TARGET_ENV)==='production'}
export function billingConfig(env=process.env){
  return {email:(env.MBS_ADMIN_EMAIL||'manojbusinesssolutions0@gmail.com').trim().toLowerCase(),password:env.MBS_ADMIN_PASSWORD,
    origin:env.MBS_ALLOWED_ORIGIN||'https://www.manojbusinesssolutions.in',seller:{name:env.MBS_SELLER_NAME||'Manoj Business Solutions',gstin:(env.MBS_SELLER_GSTIN||'').trim().toUpperCase(),address:(env.MBS_SELLER_ADDRESS||'').trim()}};
}
export function setupIssues(env,c=billingConfig(env)){
  const issues=[];
  if(!production(env))issues.push('ENV_NOT_PRODUCTION');
  if(!env.DB_HOST?.trim())issues.push('DB_HOST');
  if(!/^\d+$/.test(env.DB_PORT||'')||+env.DB_PORT<1||+env.DB_PORT>65535)issues.push('DB_PORT');
  if(!/^[a-zA-Z0-9_]+_MBS$/.test(env.DB_NAME||''))issues.push('DB_NAME');
  if(!env.DB_USER?.trim())issues.push('DB_USER');
  if(!env.DB_PASSWORD||env.DB_PASSWORD==='YOUR_MYSQL_PASSWORD')issues.push('DB_PASSWORD');
  if(!c.password||c.password.length<16||c.password.length>256)issues.push('MBS_ADMIN_PASSWORD');
  if(!gstin(c.seller.gstin))issues.push('MBS_SELLER_GSTIN');
  if(!c.seller.address)issues.push('MBS_SELLER_ADDRESS');
  return issues;
}
