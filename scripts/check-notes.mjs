// Checks every Notes link in site/arrangements.md (issue #8). Exit 1 if any link is
//  - malformed (not https://, or a Google link without a file id),
//  - not reachable for members (Google file not shared "Anyone with the link"),
//  - shared with more than Viewer (Commenter or Editor).
// Google sharing is read through the notes Apps Script (runs as the account that owns the notes,
// see apps-script/notes-sharing-endpoint.js): anonymous requests cannot see the link role.
// Usage: NOTES_SHARING_URL=... node scripts/check-notes.mjs site/arrangements.md
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Notes cells, parsed the same way as site/index.html: keep both in step.
export function notesLinks(md) {
  const links = new Set();
  for (const row of md.split('\n')) {
    if (!row.trim().startsWith('|') || /^[\s|:-]+$/.test(row)) continue;
    const [name, , notes] = row.split('|').slice(1).map(c => c.trim());
    if (name && name.toLowerCase() !== 'arrangement' && notes) links.add(notes);
  }
  return [...links];
}

// Every Google host: an anonymous fetch of a private file there still gets 200 (a sign-in page).
const GOOGLE = /(^|\.)google(usercontent)?\.com$/;
export function googleId(url) {
  const u = new URL(url);
  if (!GOOGLE.test(u.hostname)) return null;
  const id = (u.pathname.match(/\/d\/([\w-]{10,})/) || [])[1] || u.searchParams.get('id') || '';
  return /^[\w-]{10,}$/.test(id) ? id : '';  // anything else is no Drive id ('' = malformed)
}

// Returns a list of error messages, empty when all links are fine.
export async function check(md, endpoint, fetchFn = fetch) {
  const errors = [], ids = new Map();  // file id -> link
  for (const link of notesLinks(md)) {
    let id;
    try {
      if (!/^https:\/\//i.test(link)) throw new Error();
      id = googleId(link);
    } catch { errors.push(`malformed (must be an https:// link): ${link}`); continue; }
    if (id === '') errors.push(`malformed (no file id in Google link): ${link}`);
    else if (id) ids.set(id, link);
    else {
      const res = await fetchFn(link).catch(() => null);
      if (!res?.ok) errors.push(`not reachable (${res ? 'HTTP ' + res.status : 'no answer'}): ${link}`);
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
  for (const [id, link] of ids) {
    const s = sharing[id] || {error: 'missing in answer'};
    if (s.error) errors.push(`not reachable (${s.error}): ${link}`);
    else if (!/^ANYONE(_WITH_LINK)?$/.test(s.access))
      errors.push(`not reachable (shared as ${s.access}, needs "Anyone with the link"): ${link}`);
    else if (s.permission !== 'VIEW')
      errors.push(`shared as ${s.permission}, must be Viewer only: ${link}`);
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = await check(fs.readFileSync(process.argv[2], 'utf8'), process.env.NOTES_SHARING_URL);
  for (const e of errors) console.log(`::error::arrangements.md Notes: ${e}`);
  if (errors.length) process.exit(1);
  console.log('All notes links are reachable and view-only.');
}
