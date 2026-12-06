import { z } from 'zod';

export const CreateFolderSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(80),
      color: z.string().trim().min(1).max(30).optional().default('#6366F1'),
      icon: z.string().trim().min(1).max(40).optional().default('folder'),
      parentId: z.number().int().positive().nullable().optional(),
    })
    .strict(),
});

export const UpdateFolderSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
  body: z
    .object({
      name: z.string().trim().min(1).max(80).optional(),
      color: z.string().trim().min(1).max(30).optional(),
      icon: z.string().trim().min(1).max(40).optional(),
      parentId: z.number().int().positive().nullable().optional(),
      sortOrder: z.number().int().min(0).optional(),
    })
    .strict(),
});

export const FolderParamsSchema = z.object({
  params: z.object({ id: z.string().regex(/^\d+$/) }),
});
