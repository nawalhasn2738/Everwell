import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile, readFile, unlink } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { readCsv, ingestionError } from '../ingestion/csv.js';
import { validateDataset } from '../ingestion/validate.js';
import { hash } from '../analysis/util.js';

export function createIngestionService(repository, settings, uploadDir, uploadStore) {
  const directory = resolve(uploadDir);
  const filePath = key => {
    if (!/^[0-9a-f-]{36}\.csv$/.test(key)) throw new Error('Invalid stored file key');
    return join(directory, key);
  };
  const store = uploadStore || {
    async put(companyId, key, bytes) {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await writeFile(filePath(key), bytes, { flag: 'wx', mode: 0o600 });
    },
    get: (companyId, key) => readFile(filePath(key)),
    remove: (companyId, key) => unlink(filePath(key)),
  };
  const writer = user => {
    if (!['admin', 'analyst'].includes(user.role)) throw ingestionError('Permission denied', 403);
  };
  return {
    async upload(user, file, referenceYearValue) {
      writer(user);
      if (!file || !/\.csv$/i.test(file.originalname)) throw ingestionError('CSV_REQUIRED: Choose a .csv file.');
      const filename = file.originalname.split(/[\\/]/).pop();
      if (!filename || filename.length > 200) throw ingestionError('INVALID_FILENAME: Filename must be at most 200 characters.');
      const referenceYear = referenceYearValue === undefined || referenceYearValue === '' ? new Date().getUTCFullYear() : Number(referenceYearValue);
      if (!Number.isInteger(referenceYear) || referenceYear < 1900 || referenceYear > new Date().getUTCFullYear()) throw ingestionError('Reference year must be an integer from 1900 through the current year.');
      const snapshot = { ...settings, referenceYear };
      const csv = readCsv(file.buffer, snapshot);
      const id = randomUUID(), fileKey = `${id}.csv`;
      await store.put(user.company_id, fileKey, file.buffer);
      try {
        await repository.create(user.company_id, user.id, { id, filename, fileKey, fileBytes: file.buffer.length, fileSha256: createHash('sha256').update(file.buffer).digest('hex'), headers: csv.headers, settings: snapshot });
      } catch (error) { await store.remove(user.company_id, fileKey); throw error; }
      return id;
    },
    async map(user, id, mapping) {
      writer(user);
      const survey = await repository.find(user.company_id, id);
      if (!survey) throw ingestionError('Not found', 404);
      const raw = await store.get(user.company_id, survey.file_key);
      if (createHash('sha256').update(raw).digest('hex') !== survey.file_sha256) throw ingestionError('Stored file integrity check failed. Upload the source CSV again.', 409);
      const result = validateDataset(readCsv(raw, survey.settings), mapping, survey.settings);
      await repository.saveValidation(user.company_id, user.id, id, result);
      return result;
    },
    async verifyReport(user, id) {
      writer(user);
      const survey = await repository.find(user.company_id, id);
      if (!survey) throw ingestionError('Not found', 404);
      if (survey.status === 'uploaded') return survey;
      let raw;
      try { raw = await store.get(user.company_id, survey.file_key); }
      catch { throw ingestionError('Survey verification failed: original source unavailable.', 409); }
      if (createHash('sha256').update(raw).digest('hex') !== survey.file_sha256) throw ingestionError('Survey verification failed: source integrity mismatch.', 409);
      const expected = validateDataset(readCsv(raw, survey.settings), survey.mapping, survey.settings);
      const persisted = await repository.responseData(user.company_id, id);
      if (hash(expected.report) !== hash(survey.validation) || hash(expected.statistics) !== hash(survey.statistics)
        || hash(expected.responses) !== hash(persisted) || (expected.report.valid ? 'ready' : 'invalid') !== survey.status) {
        throw ingestionError('Survey verification failed: persisted claims do not match the source CSV.', 409);
      }
      return survey;
    },
    // Mandatory entry gate for Phase 3. This does not create or run an analysis.
    requireReadyForAnalysis: (user, id) => repository.requireReady(user.company_id, id),
  };
}
