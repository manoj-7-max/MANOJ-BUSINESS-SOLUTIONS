import mysql from 'mysql2/promise';
import { dbReady,prepareSchema } from '../lib/mysql-store.js';
import { production,setupIssues } from '../lib/billing-config.js';
if(production(process.env)){
  const configProblems=setupIssues(process.env);
  console.log('MBS configuration: '+(configProblems.length?configProblems.join(', '):'PASS'));
  let connection;
  try{
    if(!dbReady(process.env))throw Error('MBS database variables missing');
    connection=await mysql.createConnection({host:process.env.DB_HOST,port:Number(process.env.DB_PORT),database:process.env.DB_NAME,user:process.env.DB_USER,password:process.env.DB_PASSWORD,connectTimeout:8000,ssl:{rejectUnauthorized:true,verifyIdentity:true},multipleStatements:false});
    await prepareSchema(connection,process.env.DB_NAME);
    console.log('MBS MySQL schema: PASS');
  }catch(e){const codes=['ER_ACCESS_DENIED_ERROR','ER_DBACCESS_DENIED_ERROR','ER_BAD_DB_ERROR','ER_HOST_NOT_PRIVILEGED','ETIMEDOUT','ECONNREFUSED','ENOTFOUND','EAI_AGAIN','ECONNRESET','HANDSHAKE_SSL_ERROR','CERT_HAS_EXPIRED','DEPTH_ZERO_SELF_SIGNED_CERT','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','ER_TABLEACCESS_DENIED_ERROR'];console.log('MBS MySQL schema: FAILED (billing stays unavailable) '+(codes.includes(e.code)?e.code:'CONFIG_OR_SCHEMA_ERROR'));}
  finally{if(connection)connection.destroy();}
}else console.log('MBS MySQL setup skipped outside Production');
