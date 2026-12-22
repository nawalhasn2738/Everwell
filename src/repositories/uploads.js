import { withTenant } from '../db.js';
import { ingestionError } from '../ingestion/csv.js';

export function createUploadRepository(pool) {
  return {
    request: (user, intent) => withTenant(pool, user.company_id, async db => {
      await db.query(`INSERT INTO upload_intents(id,company_id,created_by,filename,file_key,file_bytes,file_sha256,settings)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [intent.id,user.company_id,user.id,intent.filename,intent.fileKey,intent.fileBytes,intent.fileSha256,intent.settings]);
      await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,'survey.upload_requested',$3)",[user.company_id,user.id,intent.id]);
    }),
    complete: (user, id, validate) => withTenant(pool, user.company_id, async db => {
      const intent=(await db.query('SELECT *,expires_at>now() AS unexpired FROM upload_intents WHERE company_id=$1 AND id=$2 AND created_by=$3 FOR UPDATE',[user.company_id,id,user.id])).rows[0];
      if(!intent) throw ingestionError('Not found',404);
      if(intent.state==='completed') return intent.survey_id;
      if(intent.state!=='pending'||!intent.unexpired) throw ingestionError('Upload expired. Select the source file again.',409);
      const headers=await validate(intent);
      await db.query(`INSERT INTO surveys(id,company_id,created_by,filename,file_key,file_bytes,file_sha256,headers,settings)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[intent.id,user.company_id,user.id,intent.filename,intent.file_key,intent.file_bytes,intent.file_sha256,JSON.stringify(headers),intent.settings]);
      await db.query("UPDATE upload_intents SET state='completed',survey_id=$2 WHERE id=$1",[intent.id,intent.id]);
      await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,'survey.uploaded',$3)",[user.company_id,user.id,intent.id]);
      return intent.id;
    }),
  };
}
