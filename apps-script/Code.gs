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
function doGet() {
  const out = [];
  let token;
  do {
    const res = YouTube.Playlists.list('snippet,contentDetails', {
      mine: true,
      maxResults: 50,
      pageToken: token
    });
    (res.items || []).forEach(function (p) {
      out.push({
        id: p.id,
        title: p.snippet.title,
        count: p.contentDetails.itemCount,
        kind: /#setlist/i.test(p.snippet.description || '') ? 'setlist' : 'arrangement',
        published: p.snippet.publishedAt // sorting only
      });
    });
    token = res.nextPageToken;
  } while (token);
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}
