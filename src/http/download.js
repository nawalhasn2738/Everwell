import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

// Call only after the entire export has passed source/publication verification.
// Buffer chunks preserve UTF-8 code points across writes without Content-Length.
export async function streamDownload(res, body, contentType) {
  const bytes = Buffer.from(body, 'utf8');
  res.type(contentType);
  function* chunks() { for (let offset = 0; offset < bytes.length; offset += 65536) yield bytes.subarray(offset, offset + 65536); }
  await pipeline(Readable.from(chunks()), res);
}
