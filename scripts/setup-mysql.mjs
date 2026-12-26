import mysql from 'mysql2/promise';
import {writeFile} from 'node:fs/promises';
import { dbReady,prepareSchema } from '../lib/mysql-store.js';
import { production,setupIssues } from '../lib/billing-config.js';
import { dbError,safeDriverCode } from '../lib/db-error.js';
let status='PREVIEW_SKIPPED',stage='configuration',driverCode;
if(production(process.env)){
  const configProblems=setupIssues(process.env);
  console.log('MBS configuration: '+(configProblems.length?configProblems.join(', '):'PASS'));
  let connection;
  try{
    if(!dbReady(process.env)){status='DB_CONFIG_MISSING';throw Error('MBS database variables missing');}
    stage='connect';
    connection=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD,connectTimeout:8000,ssl:{rejectUnauthorized:true,verifyIdentity:true},multipleStatements:false});
    stage='schema';
    await prepareSchema(connection,process.env.DB_NAME);
    status='DB_SCHEMA_READY';
  }catch(e){if(status!=='DB_CONFIG_MISSING')status=dbError(e);driverCode=safeDriverCode(e);}
  finally{if(connection)connection.destroy();}
  console.log('MBS MySQL schema: '+status);
}
await writeFile('public/billing-status.json',JSON.stringify({status,stage,driverCode,checkedAt:new Date().toISOString()}));
