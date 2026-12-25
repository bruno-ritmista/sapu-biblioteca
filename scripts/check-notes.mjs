// Checks the Notes link of every published entry (issue #8). Exit 1 if any link is
//  - malformed (not https://, or a Google link without a file id),
//  - not reachable for members (Google file not shared "Anyone with the link"),
//  - shared with more than Viewer (Commenter or Editor).
// Google sharing is read through the notes Apps Script (runs as the account that owns the notes,
// see apps-script/notes-sharing-endpoint.js): anonymous requests cannot see the link role.
// Reports the entry's id, never its link or name: the workflow's log is public.
// Usage: NOTES_SHARING_URL=... node scripts/check-notes.mjs entries.json   (as fetched in pages.yml: [{id, notes_url}])
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Every Google host: an anonymous fetch of a private file there still gets 200 (a sign-in page).
const GOOGLE = /(^|\.)google(usercontent)?\.com$/;
export function googleId(url) {
  const u = new URL(url);
  if (!GOOGLE.test(u.hostname)) return null;
  const id = (u.pathname.match(/\/d\/([\w-]{10,})/) || [])[1] || u.searchParams.get('id') || '';
  return /^[\w-]{10,}$/.test(id) ? id : '';  // anything else is no Drive id ('' = malformed)
}

// Returns a list of error messages, empty when all links are fine.
export async function check(entries, endpoint, fetchFn = fetch) {
  const errors = [], ids = new Map();  // file id -> first entry that links to it
  for (const { id: entry, notes_url: link } of entries) {
    if (!link) continue;
    let id;
    try {
      if (!/^https:\/\//i.test(link)) throw new Error();
      id = googleId(link);
    } catch { errors.push(`malformed (must be an https:// link): entry ${entry}`); continue; }
    if (id === '') errors.push(`malformed (no file id in Google link): entry ${entry}`);
    else if (id) { if (!ids.has(id)) ids.set(id, entry); }
    else {
      const res = await fetchFn(link).catch(() => null);
      if (!res?.ok) errors.push(`not reachable (${res ? 'HTTP ' + res.status : 'no answer'}): entry ${entry}`);
    }
  }
  if (!ids.size) return errors;
  if (!endpoint) return [...errors, 'NOTES_SHARING_URL is not set: cannot check Google sharing'];
  const url = new URL(endpoint);
  url.searchParams.set('ids', [...ids.keys()].join(','));
  const res = await fetchFn(url.href).catch(() => null);
  const sharing = res?.ok ? await res.json().catch(() => null) : null;
  if (!sharing || typeof sharing !== 'object' || Array.isArray(sharing))
    return [...errors, `notes Apps Script gave no sharing info (${res ? 'HTTP ' + res.status : 'no answer'}); is it deployed and NOTES_SHARING_URL right?`];
  for (const [id, entry] of ids) {
    const s = sharing[id] || {error: 'missing in answer'};
    if (s.error) errors.push(`not reachable (${s.error}): entry ${entry}`);
    else if (!/^ANYONE(_WITH_LINK)?$/.test(s.access))
      errors.push(`not reachable (shared as ${s.access}, needs "Anyone with the link"): entry ${entry}`);
    else if (s.permission !== 'VIEW')
      errors.push(`shared as ${s.permission}, must be Viewer only: entry ${entry}`);
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = await check(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.env.NOTES_SHARING_URL);
  for (const e of errors) console.log(`::error::Notes ${e}`);
  if (errors.length) process.exit(1);
  console.log('All notes links are reachable and view-only.');
}
