/**
 * Playlist list as JSON (Google Apps Script web app).
 *
 * Runs as the account that deploys it, so it can read that channel's
 * unlisted/private playlists. The GitHub workflow downloads this JSON.
 *
 * Setup: Services (+) -> "YouTube Data API v3" (identifier: YouTube).
 * Deploy -> New deployment -> Web app -> Execute as: Me, Access: Anyone.
 * After every edit: Deploy -> Manage deployments -> New version.
 */
function doGet(e) {
  // manual refresh of the library's database (library-sync.js): answers with counts only
  if (e && e.parameter.sync) return ContentService.createTextOutput(librarySync());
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
        // priority when tags conflict: setlist > break > desenho > show/solo > other
        kind: /#setlist\b/i.test(d) ? 'setlist'
          : /#break\b/i.test(d) ? 'break'
          : /#desenho\b/i.test(d) ? 'desenho'
          : /#(show|solo)\b/i.test(d) ? 'show' : 'other',
        published: p.snippet.publishedAt // sorting only
      });
    });
    token = res.nextPageToken;
  } while (token);
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}
