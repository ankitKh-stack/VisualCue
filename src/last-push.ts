import * as http from 'node:http';
import * as https from 'node:https';
import { json } from 'node:stream/consumers';

/**
 * When a repo was last pushed to, from GitHub. Without an answer it logs a warning and gives nothing.
 * The build log is public, so the warning names the Project file, never the repo or the error itself,
 * which can quote the key or the answer.
 */
export async function lastPush(projectFile: string, repo: string, isPublic: boolean) {
  const { GITHUB_API_URL, GITHUB_TOKEN, LAST_PUSH_KEY } = process.env;
  // Public repos do not use the Owner's key, so they keep their dates when it expires.
  const key = (!isPublic && LAST_PUSH_KEY?.trim()) || GITHUB_TOKEN;
  let reason = 'GitHub could not be reached or gave no usable answer';
  try {
    const url = `${GITHUB_API_URL || 'https://api.github.com'}/repos/${repo}`;
    // Not fetch: on Windows, Node 24 crashes when the build exits soon after an https fetch.
    const { get } = url.startsWith('https:') ? https : http;
    const response = await new Promise<http.IncomingMessage>((done, fail) => {
      const headers = { 'user-agent': 'node', ...(key && { authorization: `Bearer ${key}` }) };
      get(url, { headers, signal: AbortSignal.timeout(10_000) }, done).on('error', fail);
    });
    if (response.statusCode === 200) {
      const { pushed_at } = (await json(response)) as { pushed_at?: string | null };
      const pushed = new Date(pushed_at ?? NaN);
      if (!isNaN(pushed.getTime())) return pushed;
    } else {
      response.resume();
      reason = `GitHub answered ${response.statusCode}`;
    }
  } catch {
    // The reason above covers it.
  }
  console.warn(`Warning: ${projectFile}: no "last worked on" date; ${reason}. See docs/last-worked-on.md`);
}
