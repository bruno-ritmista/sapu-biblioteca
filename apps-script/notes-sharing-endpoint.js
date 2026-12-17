/**
 * Sharing settings of the notes files as JSON (Google Apps Script web app).
 *
 * Runs as the account that owns the notes in Google Drive (not the YouTube
 * channel account), for the notes-links check (.github/scripts/check-notes.mjs).
 * ?ids=id1,id2 answers {id: {access, permission}} or {id: {error}}.
 * Only for ids the caller already has: it never lists or searches Drive,
 * and never returns file names or content.
 *
 * Setup, with the notes account:
 *  1. New Apps Script project, paste this file.
 *  2. Project Settings -> "Show appsscript.json manifest file in editor", then add
 *     "oauthScopes": ["https://www.googleapis.com/auth/drive.readonly"]
 *     so the script may only read Drive, never change it.
 *  3. Deploy -> New deployment -> Web app -> Execute as: Me, Access: Anyone.
 *  4. Put the /exec URL in the GitHub secret NOTES_SHARING_URL.
 * After every edit: Deploy -> Manage deployments -> New version.
 */
function doGet(e) {
  const ids = String((e && e.parameter.ids) || '').split(',')
    .filter(function (id) { return /^[\w-]{10,}$/.test(id); })
    .slice(0, 100);
  const out = {};
  ids.forEach(function (id) {
    try {
      const f = DriveApp.getFileById(id);
      out[id] = {access: String(f.getSharingAccess()), permission: String(f.getSharingPermission())};
    } catch (err) {
      out[id] = {error: 'no such file, or the notes account cannot open it'};
    }
  });
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}
