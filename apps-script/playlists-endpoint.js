/**
 * Playlist list as JSON (Google Apps Script web app).
 *
 * Runs as the account that deploys it, so it can read that channel's
 * unlisted/private playlists. The GitHub workflow downloads this JSON.
 *
 * Setup: Services (+) -> "YouTube Data API v3" (identifier: YouTube).
 * Deploy -> New deployment -> Web app -> Execute as: Me, Access: Anyone.
 * After every edit: Deploy -> Manage deployments -> New version.
 *
 * ?notes=id1,id2 answers instead how those Drive files are shared, for the
 * notes-links check on pull requests (.github/scripts/check-notes.mjs).
 */
function doGet(e) {
  if (e && e.parameter.notes) return json_(noteSharing_(e.parameter.notes.split(',')));
  const out = [];
  let token;
  do {
    const res = YouTube.Playlists.list('snippet,contentDetails,status', {
      mine: true,
      maxResults: 50,
      pageToken: token
    });
    (res.items || []).forEach(function (p) {
      if (p.status.privacyStatus === 'private') return; // public and unlisted only
      if (!p.contentDetails.itemCount) return; // empty playlists are pointless to open
      const d = p.snippet.description || '';
      out.push({
        id: p.id,
        title: p.snippet.title,
        count: p.contentDetails.itemCount,
        // priority when tags conflict: setlist > arrangement > other
        kind: /#setlist\b/i.test(d) ? 'setlist'
          : /#(break|desenho|show)\b/i.test(d) ? 'arrangement' : 'other',
        published: p.snippet.publishedAt // sorting only
      });
    });
    token = res.nextPageToken;
  } while (token);
  return json_(out);
}

// {id: {access, permission}} or {id: {error}}. Sharing settings only, never names or content.
function noteSharing_(ids) {
  const out = {};
  ids.slice(0, 100).forEach(function (id) {
    try {
      const f = DriveApp.getFileById(id);
      out[id] = {access: String(f.getSharingAccess()), permission: String(f.getSharingPermission())};
    } catch (err) {
      out[id] = {error: 'no such file, or the channel account cannot open it'};
    }
  });
  return out;
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
