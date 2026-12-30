// The API document entries of the feedback and usage routes (standard/feedback.ts), with the answers they send (#1926).
//
//   export const operations = { ...feedbackOperations, ... };   // in backend/src/openapi.ts
import { z } from 'zod/v4';

import type { Operation } from './openapi.js';

const category = z.enum(['bug', 'idea', 'other']);
const input = z.object({ category, message: z.string().min(1).max(2000), path: z.string().startsWith('/').max(100) });
const entry = z.object({ id: z.int(), category, message: z.string(), path: z.string(), createdAt: z.string() });

export const feedbackOperations: Record<string, Operation> = {
  'POST /api/feedback': {
    summary: 'Send in-app feedback; at most 20 an hour',
    body: ['FeedbackInput', input],
    response: ['FeedbackSaved', z.object({ id: z.int() })],
    status: [201, 400, 429, 500],
  },
  'GET /api/feedback': {
    summary: 'List the newest 100 feedback messages, for the owner',
    response: ['FeedbackList', z.object({ feedback: z.array(entry).max(100) })],
    status: [200, 403, 500],
  },
  'POST /api/usage': {
    summary: 'Count one use of a key action for today; no user, session or page is stored',
    body: ['UsageInput', z.object({ action: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/) })],
    status: [204, 400],
  },
};
