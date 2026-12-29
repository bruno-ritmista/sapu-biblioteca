// Checks the notes, audio and lyrics links of every published entry (issues #8, #46, #47). Exit 1 if any link is
//  - malformed (not https://, or a Google link without a file id),
//  - not reachable for members (Google file not shared "Anyone with the link"),
//  - shared with more than Viewer (Commenter or Editor).
// Google sharing is read from the Drive API with only an API key: it answers what anyone with the link may do.
// Private and deleted files look the same to it.
// Reports the entry's id, never a link, file id, name or the key: the workflow's log is public.
// Usage: DRIVE_API_KEY=... node scripts/check-notes.mjs entries.json   (as fetched in pages.yml: [{id, notes_url, audio_url, lyrics_url}])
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
export async function check(entries, key, fetchFn = fetch) {
  const errors = [], ids = new Map();  // file id -> first link to it, and where: "audio of entry <id>"
  const links = entries.flatMap(e => ['notes', 'audio', 'lyrics'].map(k => [e[k + '_url'], `${k} of entry ${e.id}`]));
  for (const [link, where] of links) {
    if (!link) continue;
    let id;
    try {
      if (!/^https:\/\//i.test(link)) throw new Error();
      id = googleId(link);
    } catch { errors.push(`malformed (must be an https:// link): ${where}`); continue; }
    if (id === '') errors.push(`malformed (no file id in Google link): ${where}`);
    else if (id) { if (!ids.has(id)) ids.set(id, [link, where]); }
    else {
      const res = await fetchFn(link).catch(() => null);
      if (!res?.ok) errors.push(`not reachable (${res ? 'HTTP ' + res.status : 'no answer'}): ${where}`);
    }
  }
  if (!ids.size) return errors;
  if (!key) return [...errors, 'DRIVE_API_KEY is not set: cannot check Google sharing'];
  for (const [id, [link, where]] of ids) {
    const headers = {'X-Goog-Api-Key': key}, resourceKey = new URL(link).searchParams.get('resourcekey') ?? '';  // some older files need it
    if (/^[\w-]+$/.test(resourceKey)) headers['X-Goog-Drive-Resource-Keys'] = `${id}/${resourceKey}`;
    const res = await fetchFn(`https://www.googleapis.com/drive/v3/files/${id}?fields=capabilities(canEdit,canComment)&supportsAllDrives=true`, {headers}).catch(() => null);
    if (res?.status === 404) { errors.push(`not reachable (private or deleted, needs "Anyone with the link"): ${where}`); continue; }
    const body = await res?.json().catch(() => null), {canEdit, canComment} = res?.ok && body?.capabilities || {};
    if (typeof canEdit !== 'boolean' || typeof canComment !== 'boolean') {  // says nothing about the entry, e.g. a wrong key
      const e = body?.error, reason = e?.details?.[0]?.reason ?? e?.errors?.[0]?.reason;  // never its message: it can quote the file id
      return [...errors, `Google Drive gave no sharing info (${res ? 'HTTP ' + res.status : 'no answer'}${/^\w+$/.test(reason ?? '') ? ', ' + reason : ''})`];
    }
    if (canEdit || canComment) errors.push(`shared as ${canEdit ? 'EDIT' : 'COMMENT'}, must be Viewer only: ${where}`);
  }
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = await check(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), process.env.DRIVE_API_KEY);
  for (const e of errors) console.log(`::error::Link check: ${e}`);
  // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
  if (errors.length) process.exitCode = 1;
  else console.log('All notes, audio and lyrics links are reachable and view-only.');
}
