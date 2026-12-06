import { z } from 'zod';
import { INKFOLIO_PAGE_SIZES } from '@inkfolio/shared';

export const ListNotebooksSchema = z.object({
  query: z.object({
    view: z
      .enum(['all', 'recent', 'favorites', 'shared', 'archived', 'trashed'])
      .optional()
      .default('all'),
    folderId: z.string().regex(/^\d+$/).optional(),
    search: z.string().trim().optional(),
    sortBy: z
      .enum(['lastEditedAt', 'createdAt', 'title', 'sortOrder'])
      .optional()
      .default('lastEditedAt'),
    sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(50),
  }),
});

export const CreateNotebookSchema = z.object({
  body: z
    .object({
      title: z.string().trim().min(1).max(150),
      description: z.string().trim().max(2000).optional(),
      folderId: z.number().int().positive().nullable().optional(),
      coverImage: z.string().trim().max(500).nullable().optional(),
      coverColor: z.string().trim().max(40).optional().default('#2B4C7E'),
      icon: z.string().trim().max(40).optional().default('book-open'),
      pageSize: z.enum(INKFOLIO_PAGE_SIZES).optional().default('A4'),
      defaultTemplateId: z.string().trim().max(100).optional().default('blank'),
      defaultPaperBg: z.string().trim().max(30).optional().default('#FAF8F4'),
      theme: z.string().trim().max(40).optional().default('classic'),
    })
    .strict(),
});

export const UpdateNotebookSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
  body: z
    .object({
      title: z.string().trim().min(1).max(150).optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      folderId: z.number().int().positive().nullable().optional(),
      coverImage: z.string().trim().max(500).nullable().optional(),
      coverColor: z.string().trim().max(40).optional(),
      icon: z.string().trim().max(40).optional(),
      pageSize: z.enum(INKFOLIO_PAGE_SIZES).optional(),
      defaultTemplateId: z.string().trim().max(100).optional(),
      defaultPaperBg: z.string().trim().max(30).optional(),
      theme: z.string().trim().max(40).optional(),
      isFavorite: z.boolean().optional(),
      isArchived: z.boolean().optional(),
      sortOrder: z.number().int().min(0).optional(),
    })
    .strict(),
});

export const ReorderNotebooksSchema = z.object({
  body: z
    .object({
      items: z
        .array(
          z.object({
            id: z.number().int().positive(),
            sortOrder: z.number().int().min(0),
            folderId: z.number().int().positive().nullable().optional(),
          })
        )
        .min(1),
    })
    .strict(),
});

export const NotebookParamsSchema = z.object({
  params: z.object({ id: z.string().min(1) }),
});
