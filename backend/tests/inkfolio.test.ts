import assert from 'node:assert/strict';
import test from 'node:test';
import { SYSTEM_TEMPLATES } from '../src/modules/templates/seed-data';
import { CreateNotebookSchema } from '../src/modules/notebooks/validation';
import { UpdatePageSchema } from '../src/modules/pages/validation';
import { computeNextRunAt } from '../src/modules/automations/service';
import {
  extractPlainTextFromTiptap,
  scoreAndRankSentences,
} from '../src/shared/ai-provider.service';

void test('provides at least 50 built-in Inkfolio page templates', () => {
  assert.ok(SYSTEM_TEMPLATES.length >= 50);
  const slugs = new Set(SYSTEM_TEMPLATES.map((t) => t.slug));
  assert.equal(slugs.size, SYSTEM_TEMPLATES.length);
  assert.ok(slugs.has('cornell-notes'));
  assert.ok(slugs.has('music-manuscript'));
  assert.ok(slugs.has('isometric-grid'));
});

void test('notebook and page schemas validate strict payloads', () => {
  const validNotebook = CreateNotebookSchema.safeParse({
    body: { title: 'Machine Learning Notes', pageSize: 'A4', defaultTemplateId: 'cornell-notes' },
  });
  assert.equal(validNotebook.success, true);

  const invalidPage = UpdatePageSchema.safeParse({
    params: { id: '1' },
    body: { unknownField: true },
  });
  assert.equal(invalidPage.success, false);
});

void test('tiptap plain-text extraction and extractive ranking work deterministically', () => {
  const text = extractPlainTextFromTiptap({
    type: 'doc',
    content: [
      { type: 'heading', content: [{ type: 'text', text: 'Gradient Descent' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Gradient descent minimizes a differentiable loss function iteratively.',
          },
        ],
      },
    ],
  });
  assert.ok(text.includes('Gradient Descent'));
  assert.ok(text.includes('differentiable loss function'));

  const ranked = scoreAndRankSentences(text, 'loss function', 2);
  assert.ok(ranked.length >= 1);
  assert.ok(ranked[0].includes('loss function'));
});

void test('automation scheduler computes valid future nextRunAt timestamps', () => {
  const now = new Date('2026-12-06T10:00:00Z');
  const nextDaily = computeNextRunAt({
    frequency: 'DAILY',
    timeOfDay: '09:00',
    fromDate: now,
  });
  assert.ok(nextDaily !== null);
  assert.ok(nextDaily > now);
});
