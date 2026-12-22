import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { domainError } from '../security/errors.js';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';

export function createNeonUploadStore(settings, dependencies = {}) {
  const endpoint = new URL(settings.endpoint);
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || endpoint.pathname !== '/' || endpoint.search || endpoint.hash) throw new Error('Private storage requires an HTTPS origin without credentials or a path');
  const client = dependencies.client || new S3Client({ endpoint: endpoint.origin, region: settings.region, forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED',
    credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey }, maxAttempts: 2 });
  const key = (companyId, fileKey) => {
    if (!/^[0-9a-f-]{36}$/i.test(companyId) || !/^[0-9a-f-]{36}\.csv$/.test(fileKey)) throw new Error('Invalid private upload key');
    return `${companyId}/${fileKey}`;
  };
  const send = async command => {
    try { return await client.send(command, { abortSignal: AbortSignal.timeout(20000) }); }
    catch { throw domainError('Private upload storage is unavailable. Try again later.', { status: 503 }); }
  };
  const read = async objectKey => {
    const result = await send(new GetObjectCommand({ Bucket: settings.bucket, Key: objectKey }));
    if (!result.Body || !Number.isSafeInteger(result.ContentLength) || result.ContentLength < 1 || result.ContentLength > settings.maxFileBytes) throw domainError('Stored upload exceeds its source limits.', { status: 409 });
    const chunks = []; let length = 0;
    try {
      for await (const chunk of result.Body) {
        length += chunk.length;
        if (length > settings.maxFileBytes || length > result.ContentLength) throw Error('Object size mismatch');
        chunks.push(Buffer.from(chunk));
      }
      if (length !== result.ContentLength) throw Error('Incomplete object');
      return Buffer.concat(chunks, length);
    } catch { result.Body.destroy?.(); throw domainError('Stored upload failed integrity checks.', { status: 409 }); }
  };
  return {
    async signUpload(companyId, fileKey, bytes, digest) {
      if (!Number.isSafeInteger(bytes) || bytes < 1 || bytes > settings.maxFileBytes || !/^[a-f0-9]{64}$/.test(digest)) throw Error('Invalid private upload policy');
      try {
        return await (dependencies.signPost || createPresignedPost)(client, {
          Bucket: settings.bucket, Key: `pending/${key(companyId, fileKey)}`, Expires: 300,
          Fields: { 'Content-Type': 'text/csv', 'x-amz-meta-sha256': digest },
          Conditions: [['content-length-range', bytes, bytes], ['eq', '$Content-Type', 'text/csv'], ['eq', '$x-amz-meta-sha256', digest]],
        });
      } catch { throw domainError('Private upload storage is unavailable. Try again later.', { status: 503 }); }
    },
    getPending: (companyId, fileKey) => read(`pending/${key(companyId, fileKey)}`),
    async removePending(companyId, fileKey) { await send(new DeleteObjectCommand({ Bucket: settings.bucket, Key: `pending/${key(companyId, fileKey)}` })); },
    async put(companyId, fileKey, bytes) {
      await send(new PutObjectCommand({ Bucket: settings.bucket, Key: key(companyId, fileKey), Body: bytes, ContentType: 'text/csv', IfNoneMatch: '*' }));
    },
    get: (companyId, fileKey) => read(key(companyId, fileKey)),
    async remove(companyId, fileKey) { await send(new DeleteObjectCommand({ Bucket: settings.bucket, Key: key(companyId, fileKey) })); },
  };
}
