import { promises as fs } from 'fs';
import path from 'path';
import { env } from '@/config';
import { logger } from '@/logger';

const uploadRoot = path.resolve(process.cwd(), env.UPLOAD_PATH);

const removeWithinUploadRoot = async (filePath: string): Promise<void> => {
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(`${uploadRoot}${path.sep}`)) return;

  try {
    await fs.unlink(resolvedPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      logger.warn({ error, filePath: resolvedPath }, 'Could not remove local upload');
    }
  }
};

export const removeUploadedFile = async (file?: Express.Multer.File): Promise<void> => {
  if (file?.path) await removeWithinUploadRoot(file.path);
};

export const removeUploadByUrl = async (fileUrl?: string | null): Promise<void> => {
  const prefix = '/uploads/';
  if (!fileUrl?.startsWith(prefix)) return;
  await removeWithinUploadRoot(path.join(uploadRoot, fileUrl.slice(prefix.length)));
};
