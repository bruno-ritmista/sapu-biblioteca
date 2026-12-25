// Checks the notes, audio and lyrics links of every published entry (issues #8, #46, #47). Exit 1 if any link is
//  - malformed (not https://, or a Google link without a file id),
//  - not reachable for members (Google file not shared "Anyone with the link"),
//  - shared with more than Viewer (Commenter or Editor).
// Google sharing is read through the notes Apps Script (runs as an account that can open all the files,
// see apps-script/notes-sharing-endpoint.js): anonymous requests cannot see the link role.
// Reports the entry's id, never its link or name: the workflow's log is public.
// Usage: NOTES_SHARING_URL=... node scripts/check-notes.mjs entries.json   (as fetched in pages.yml: [{id, notes_url, audio_url, lyrics_url}])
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
  const errors = [], ids = new Map();  // file id -> first link to it, e.g. "audio of entry <id>"
  const links = entries.flatMap(e => ['notes', 'audio', 'lyrics'].map(k => [e[k + '_url'], `${k} of entry ${e.id}`]));
  for (const [link, where] of links) {
    if (!link) continue;
    let id;
    try {
      if (!/^https:\/\//i.test(link)) throw new Error();
      id = googleId(link);
    } catch { errors.push(`malformed (must be an https:// link): ${where}`); continue; }
    if (id === '') errors.push(`malformed (no file id in Google link): ${where}`);
    else if (id) { if (!ids.has(id)) ids.set(id, where); }
    else {
      const res = await fetchFn(link).catch(() => null);
      if (!res?.ok) errors.push(`not reachable (${res ? 'HTTP ' + res.status : 'no answer'}): ${where}`);
    }
  }
  if (!ids.size) return errors;
  if (!endpoint) return [...errors, 'NOTES_SHARING_URL is not set: cannot check Google sharing'];
  const sharing = {}, all = [...ids.keys()];
  for (let i = 0; i < all.length; i += 100) {  // the endpoint answers at most 100 ids per request
    const url = new URL(endpoint);
    url.searchParams.set('ids', all.slice(i, i + 100).join(','));
    const res = await fetchFn(url.href).catch(() => null);
    const part = res?.ok ? await res.json().catch(() => null) : null;
    if (!part || typeof part !== 'object' || Array.isArray(part))
      return [...errors, `notes Apps Script gave no sharing info (${res ? 'HTTP ' + res.status : 'no answer'}); is it deployed and NOTES_SHARING_URL right?`];
    Object.assign(sharing, part);
  }
  for (const [id, where] of ids) {
    const s = sharing[id] || {error: 'missing in answer'};
    if (s.error) errors.push(`not reachable (${s.error}): ${where}`);
    else if (!/^ANYONE(_WITH_LINK)?$/.test(s.access))
      errors.push(`not reachable (shared as ${s.access}, needs "Anyone with the link"): ${where}`);
    else if (s.permission !== 'VIEW')
      errors.push(`shared as ${s.permission}, must be Viewer only: ${where}`);
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = await check(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.env.NOTES_SHARING_URL);
  for (const e of errors) console.log(`::error::Link check: ${e}`);
  if (errors.length) process.exit(1);
  console.log('All notes, audio and lyrics links are reachable and view-only.');
}
