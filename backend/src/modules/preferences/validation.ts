import { z } from 'zod';

export const UpdatePreferencesSchema = z.object({
  body: z
    .object({
      onboardingCompleted: z.boolean().optional(),
      usageGoals: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
      workspaceAppearance: z.string().trim().min(1).max(60).optional(),
      theme: z.enum(['light', 'dark', 'system']).optional(),
      defaultPageSize: z.enum(['A4', 'LETTER', 'A5', 'INFINITE', 'WIDESCREEN']).optional(),
      defaultTemplateId: z.string().trim().min(1).max(100).optional(),
      defaultPaperBg: z.string().trim().min(1).max(30).optional(),
      editorPreferences: z.record(z.unknown()).optional(),
      drawingPreferences: z.record(z.unknown()).optional(),
      aiPreferences: z.record(z.unknown()).optional(),
      notificationPreferences: z.record(z.unknown()).optional(),
      connectedServices: z.record(z.unknown()).optional(),
      language: z.string().trim().min(2).max(15).optional(),
    })
    .strict(),
});

export const RevokeSessionParamsSchema = z.object({
  params: z.object({
    id: z.string().regex(/^\d+$/, 'Invalid session id'),
  }),
});

export type UpdatePreferencesInput = z.infer<typeof UpdatePreferencesSchema>['body'];
