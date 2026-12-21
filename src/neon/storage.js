import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { domainError } from '../security/errors.js';

export function createNeonUploadStore(settings) {
  const endpoint = new URL(settings.endpoint);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) throw new Error('Private storage requires an HTTPS endpoint');
  const client = new S3Client({ endpoint: endpoint.origin, region: settings.region, forcePathStyle: true,
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey }, maxAttempts: 2 });
  const key = (companyId, fileKey) => {
    if (!/^[0-9a-f-]{36}$/i.test(companyId) || !/^[0-9a-f-]{36}\.csv$/.test(fileKey)) throw new Error('Invalid private upload key');
    return `${companyId}/${fileKey}`;
  };
  const send = async command => {
    try { return await client.send(command, { abortSignal: AbortSignal.timeout(20000) }); }
    catch { throw domainError('Private upload storage is unavailable. Try again later.', { status: 503 }); }
  };
  return {
    async put(companyId, fileKey, bytes) {
      await send(new PutObjectCommand({ Bucket: settings.bucket, Key: key(companyId, fileKey), Body: bytes, ContentType: 'text/csv', IfNoneMatch: '*' }));
    },
    async get(companyId, fileKey) {
      const result = await send(new GetObjectCommand({ Bucket: settings.bucket, Key: key(companyId, fileKey) }));
      if (!result.Body || !Number.isFinite(result.ContentLength) || result.ContentLength > settings.maxFileBytes) throw domainError('Stored upload exceeds its source limits.', { status: 409 });
      return Buffer.from(await result.Body.transformToByteArray());
    },
    async remove(companyId, fileKey) { await send(new DeleteObjectCommand({ Bucket: settings.bucket, Key: key(companyId, fileKey) })); },
  };
}
