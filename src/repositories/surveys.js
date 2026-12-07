import { withTenant } from '../db.js';
import { ingestionError } from '../ingestion/csv.js';

export function createSurveyRepository(pool) {
  return {
    list: companyId => withTenant(pool, companyId, async db =>
      (await db.query('SELECT id,filename,status,created_at FROM surveys WHERE company_id=$1 ORDER BY created_at DESC LIMIT 100', [companyId])).rows),
    find: (companyId, id) => withTenant(pool, companyId, async db =>
      (await db.query('SELECT * FROM surveys WHERE company_id=$1 AND id=$2', [companyId, id])).rows[0]),
    responseData: (companyId, id) => withTenant(pool, companyId, async db =>
      (await db.query('SELECT * FROM responses WHERE company_id=$1 AND survey_id=$2 ORDER BY source_row,id', [companyId, id])).rows.map(r => ({
        sourceRow: r.source_row, respondentId: r.respondent_id, age: r.age, birthYear: r.birth_year, generation: r.generation,
        region: r.region, rating: r.rating, likes: r.likes, dislikes: r.dislikes, text: r.text,
        untrustedInstructions: r.untrusted_instructions, rawValues: r.raw_values,
      }))),
    create: (companyId, actorId, survey) => withTenant(pool, companyId, async db => {
      await db.query(`INSERT INTO surveys(id,company_id,created_by,filename,file_key,file_bytes,file_sha256,headers,settings)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [survey.id, companyId, actorId, survey.filename, survey.fileKey, survey.fileBytes, survey.fileSha256, JSON.stringify(survey.headers), survey.settings]);
      await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,'survey.uploaded',$3)", [companyId, actorId, survey.id]);
    }),
    saveValidation: (companyId, actorId, id, result) => withTenant(pool, companyId, async db => {
      const { rows: [survey] } = await db.query('SELECT id FROM surveys WHERE company_id=$1 AND id=$2 FOR UPDATE', [companyId, id]);
      if (!survey) throw ingestionError('Not found', 404);
      if ((await db.query('SELECT 1 FROM jobs WHERE company_id=$1 AND survey_id=$2 LIMIT 1', [companyId, id])).rowCount) {
        throw ingestionError('This survey is linked to a job and cannot be remapped. Upload a new survey.', 409);
      }
      await db.query('DELETE FROM responses WHERE company_id=$1 AND survey_id=$2', [companyId, id]);
      // Bounded batches avoid one round trip per response and PostgreSQL's bind limit.
      for (let offset = 0; offset < result.responses.length; offset += 250) {
        const batch = result.responses.slice(offset, offset + 250);
        await db.query(`INSERT INTO responses(company_id,survey_id,respondent_id,source_row,age,birth_year,generation,region,rating,likes,dislikes,text,raw_values,untrusted_instructions)
          SELECT $1::uuid,$2::uuid,r."respondentId",r."sourceRow",r.age,r."birthYear",r.generation,r.region,r.rating,r.likes,r.dislikes,r.text,r."rawValues",r."untrustedInstructions"
          FROM jsonb_to_recordset($3::jsonb) AS r("respondentId" text,"sourceRow" integer,age integer,"birthYear" integer,generation text,region text,rating double precision,likes text,dislikes text,text text,"rawValues" jsonb,"untrustedInstructions" boolean)`, [companyId, id, JSON.stringify(batch)]);
      }
      await db.query(`UPDATE surveys SET mapping=$3, validation=$4, statistics=$5, status=$6,
        mapping_version=mapping_version+1, validated_at=now() WHERE company_id=$1 AND id=$2`, [companyId, id, result.mapping, result.report, result.statistics, result.report.valid ? 'ready' : 'invalid']);
      await db.query("INSERT INTO audit_events(company_id,actor_id,action,entity_id) VALUES($1,$2,$3,$4)", [companyId, actorId, result.report.valid ? 'survey.validated' : 'survey.invalid', id]);
    }),
    requireReady: (companyId, id) => withTenant(pool, companyId, async db => {
      const { rows: [survey] } = await db.query(`SELECT s.*, (SELECT count(*)::int FROM responses r WHERE r.company_id=$1 AND r.survey_id=s.id) AS response_count
        FROM surveys s WHERE s.company_id=$1 AND s.id=$2 FOR SHARE`, [companyId, id]);
      if (!survey) throw ingestionError('Not found', 404);
      if (survey.status !== 'ready' || survey.validation.valid !== true || !survey.response_count || survey.response_count !== survey.statistics?.respondents) {
        throw ingestionError('Survey is not validated and ready for analysis.', 409);
      }
      return survey;
    }),
  };
}
