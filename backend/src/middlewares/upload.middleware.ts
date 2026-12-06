import { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { multerConfig } from '@/config/multer';
import { MESSAGES } from '@/constants';

type FileType = 'image' | 'document' | 'video' | 'audio';

const extensionByMimeType: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'text/plain': '.txt',
  'video/mp4': '.mp4',
  'video/mpeg': '.mpeg',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
  'audio/webm': '.webm',
  'audio/mp4': '.m4a',
};

const normalizeMime = (mimeType: string): string => mimeType.split(';')[0].trim().toLowerCase();

const createStorage = (type: FileType): multer.StorageEngine =>
  multer.diskStorage({
    destination: (
      req: Request,
      _file: Express.Multer.File,
      callback: (error: Error | null, destination: string) => void
    ) => {
      const uploadPath = path.resolve(multerConfig.getUploadPath(type));
      fs.mkdirSync(uploadPath, { recursive: true });
      (req as Request & { uploadedPath?: string }).uploadedPath = uploadPath;
      callback(null, uploadPath);
    },
    filename: (
      _req: Request,
      file: Express.Multer.File,
      callback: (error: Error | null, filename: string) => void
    ) => {
      const extension = extensionByMimeType[normalizeMime(file.mimetype)] ?? '';
      callback(null, `${uuidv4()}${extension}`);
    },
  });

const fileFilter =
  (allowedTypes: readonly string[]): multer.Options['fileFilter'] =>
  (_req, file, callback) => {
    const normalized = normalizeMime(file.mimetype);
    if (allowedTypes.includes(normalized) && extensionByMimeType[normalized]) {
      callback(null, true);
      return;
    }
    callback(new Error(`Invalid file type: ${file.mimetype}`));
  };

const createUploader = (
  type: FileType,
  allowedTypes: readonly string[],
  fileSize: number
): multer.Multer =>
  multer({
    storage: createStorage(type),
    fileFilter: fileFilter(allowedTypes),
    limits: { fileSize, files: 1 },
  });

export const uploadImage = createUploader(
  'image',
  multerConfig.allowedMimeTypes.images,
  multerConfig.maxFileSize.image
);
export const uploadDocument = createUploader(
  'document',
  [...multerConfig.allowedMimeTypes.documents, ...multerConfig.allowedMimeTypes.images],
  multerConfig.maxFileSize.document
);
export const uploadVideo = createUploader(
  'video',
  multerConfig.allowedMimeTypes.videos,
  multerConfig.maxFileSize.video
);
export const uploadAudio = createUploader(
  'audio',
  multerConfig.allowedMimeTypes.audio,
  multerConfig.maxFileSize.audio
);

export const handleMulterError = (
  error: Error | multer.MulterError,
  _req: Request,
  res: Response,
  next: NextFunction
): Response | void => {
  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? MESSAGES.FILE_TOO_LARGE
        : error.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Unexpected file field'
          : error.message;
    return res.status(400).json({ success: false, message });
  }

  if (error.message.includes('Invalid file type')) {
    return res.status(400).json({ success: false, message: MESSAGES.INVALID_FILE_TYPE });
  }
  next(error);
};
