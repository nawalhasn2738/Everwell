import multer from 'multer';
import { ingestionError } from '../ingestion/csv.js';

export function csvUpload(settings) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: settings.maxFileBytes, files: 1, fields: 3, parts: 4, fieldSize: 1024 },
    fileFilter(req, file, callback) {
      callback(/\.csv$/i.test(file.originalname) ? null : ingestionError('CSV_REQUIRED: Only .csv files are accepted.'), /\.csv$/i.test(file.originalname));
    },
  }).single('file');
  return (req, res, next) => upload(req, res, error => {
    if (error instanceof multer.MulterError) return next(ingestionError(error.code === 'LIMIT_FILE_SIZE' ? `FILE_TOO_LARGE: Maximum ${settings.maxFileBytes} bytes.` : `INVALID_UPLOAD: ${error.message}`, error.code === 'LIMIT_FILE_SIZE' ? 413 : 400));
    next(error);
  });
}
