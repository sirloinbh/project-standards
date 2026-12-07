// Browser side of in-app feedback and usage counts (#1328). Both go to the app's own API (`POST /api/feedback`, `POST /api/usage`); nothing
// leaves the app and no package is needed. Docs: docs/feedback.md in project-standards.
//
//   await sendFeedback({ category: 'idea', message: 'Add a rest timer' });   // from a feedback form
//   trackAction('save-workout');                                              // after a key action succeeded
export type FeedbackCategory = 'bug' | 'idea' | 'other';

/** The page the user is on, without the query and fragment (they can hold personal text). The server also cleans it. */
export const currentPath = (loc: Pick<Location, 'pathname'> = window.location) =>
  loc.pathname || '/';

/** Sends one message. Rejects with an Error whose message is safe to show. */
export async function sendFeedback(
  input: { category: FeedbackCategory; message: string; path?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ id: number }> {
  let response: Response;
  try {
    response = await fetchImpl('/api/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        category: input.category,
        message: input.message,
        path: input.path ?? currentPath(),
      }),
    });
  } catch {
    throw new Error('Could not reach the server. Try again.');
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { error?: unknown } | null;
    throw new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : 'The feedback could not be sent.',
    );
  }
  return (await response.json()) as { id: number };
}

/** Counts one use of a key action (lower-case letters, digits and hyphens, at most 40). Never throws and never waits: a lost count is fine. */
export function trackAction(action: string, fetchImpl: typeof fetch = fetch): void {
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(action)) return;
  try {
    void fetchImpl('/api/usage', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action }),
    }).catch(() => undefined);
  } catch {
    // Counting must never break the screen.
  }
}
