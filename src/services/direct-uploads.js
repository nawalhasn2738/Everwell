import { randomUUID,createHash } from 'node:crypto';
import { ingestionError,readCsv } from '../ingestion/csv.js';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const authorize=user=>{if(!['admin','analyst'].includes(user.role))throw ingestionError('Permission denied',403);};
export function createDirectUploadService(repository,store,settings) {
  return {
    async request(user,body) {
      authorize(user);
      if(!body||typeof body.filename!=='string'||!/^.+\.csv$/i.test(body.filename)||/[\\/]/.test(body.filename)||body.filename.length>200||body.contentType!=='text/csv')throw ingestionError('Choose a CSV file with a valid filename and content type.');
      if(!Number.isSafeInteger(body.bytes)||body.bytes<1||body.bytes>settings.maxFileBytes||typeof body.sha256!=='string'||!/^[a-f0-9]{64}$/.test(body.sha256))throw ingestionError('Invalid upload size or integrity digest.');
      const referenceYear=Number(body.referenceYear);
      if(!Number.isInteger(referenceYear)||referenceYear<1900||referenceYear>new Date().getUTCFullYear())throw ingestionError('Invalid age reference year.');
      const id=randomUUID(),fileKey=`${id}.csv`;
      await repository.request(user,{id,filename:body.filename,fileKey,fileBytes:body.bytes,fileSha256:body.sha256,settings:{...settings,referenceYear}});
      const post=await store.signUpload(user.company_id,fileKey,body.bytes,body.sha256);
      return {id,...post};
    },
    complete(user,id) {
      authorize(user);
      return repository.complete(user,id,async intent=>{
        const bytes=await store.getPending(user.company_id,intent.file_key);
        if(bytes.length!==intent.file_bytes||sha(bytes)!==intent.file_sha256)throw ingestionError('Upload integrity verification failed. Upload the original file again.',409);
        const csv=readCsv(bytes,intent.settings);
        try {await store.put(user.company_id,intent.file_key,bytes);}
        catch(error) {
          // A previous durable write may have succeeded before a transaction or
          // transport failed. Recover only an exact immutable approved copy.
          let approved;try{approved=await store.get(user.company_id,intent.file_key);}catch{throw error;}
          if(approved.length!==intent.file_bytes||sha(approved)!==intent.file_sha256)throw error;
        }
        return csv.headers;
      });
    },
  };
}

export async function cleanupPendingUploads(pool,store,limit=2) {
  const {rows}=await pool.query('SELECT * FROM claim_upload_cleanup($1)',[limit]);let cleaned=0;
  for(const row of rows) {
    try {
      await store.removePending(row.company_id,row.file_key);
      // Expired, unpublished copies can remain after a successful object write
      // followed by SQL rollback. Completed surveys are never removed.
      if(row.state==='expired')await store.remove(row.company_id,row.file_key);
      const result=await pool.query('SELECT finish_upload_cleanup($1,$2) AS finished',[row.id,row.cleanup_token]);
      if(result.rows[0]?.finished)cleaned++;
    }
    catch { /* The lease expires for bounded retry without exposing storage errors. */ }
  }
  return cleaned;
}
