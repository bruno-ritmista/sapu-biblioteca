/**
 * Admin bridge for scripts/youtube-check.mjs and scripts/youtube-set.mjs (Google Apps Script web app).
 *
 * Same Apps Script project and /exec URL as playlists-endpoint.js (channel account):
 * doGet there serves the playlist list and starts the sync (library-sync.js), doPost here reads
 * and updates the channel's videos and playlists. All rule logic is local; this file only checks the token and calls the API.
 *
 * Setup: Project Settings -> Script properties -> ADMIN_TOKEN = a long random string.
 * Then run doPost once in the editor and approve the access: it does nothing without a request, but
 * the sync alone only ever asked to read YouTube, and updates need more.
 * After every edit: Deploy -> Manage deployments -> edit the existing deployment -> New version
 * (keeps the /exec URL).
 *
 * POST {token, action: "dump"}   -> {videos: [Video], playlists: [Playlist + items]}
 * POST {token, action: "update", videos: [{id, part, resource}], playlists: [...]}
 *                                -> {videos: [{id, ok, error}], playlists: [...]}
 */
function doPost(e) {
  let out;
  try {
    const body = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN');
    if (!token || body.token !== token) out = {error: 'forbidden'};  // !token: unset must not let {token: null} in
    else if (body.action === 'dump') out = adminDump_();
    else if (body.action === 'update') out = {
      videos: (body.videos || []).map(function (u) { return adminTry_(u.id, function () { YouTube.Videos.update(u.resource, u.part); }); }),
      playlists: (body.playlists || []).map(function (u) { return adminTry_(u.id, function () { YouTube.Playlists.update(u.resource, u.part); }); })
    };
    else out = {error: 'unknown action'};
  } catch (err) {
    out = {error: String(err && err.message || err)};
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function adminTry_(id, fn) {
  try { fn(); return {id: id, ok: true}; } catch (err) { return {id: id, ok: false, error: String(err && err.message || err)}; }
}

// Every page of a list call: fn(pageToken) returns one API response.
function adminAll_(fn) {
  const out = [];
  let token;
  do {
    const res = fn(token);
    out.push.apply(out, res.items || []);
    token = res.nextPageToken;
  } while (token);
  return out;
}

function adminItems_(playlistId, part) {
  return adminAll_(function (t) { return YouTube.PlaylistItems.list(part, {playlistId: playlistId, maxResults: 50, pageToken: t}); });
}

function adminDump_() {
  // the uploads playlist lists private and unlisted uploads too, because the owner is signed in
  const uploads = YouTube.Channels.list('contentDetails', {mine: true}).items[0].contentDetails.relatedPlaylists.uploads;
  const ids = adminItems_(uploads, 'contentDetails').map(function (it) { return it.contentDetails.videoId; });
  const videos = [];
  for (let i = 0; i < ids.length; i += 50)
    videos.push.apply(videos, YouTube.Videos.list('snippet,status,paidProductPlacementDetails,localizations', {id: ids.slice(i, i + 50).join(','), maxResults: 50}).items || []);
  const playlists = adminAll_(function (t) {
    return YouTube.Playlists.list('snippet,status,contentDetails,localizations', {mine: true, maxResults: 50, pageToken: t});
  });
  playlists.forEach(function (p) {
    // deleted videos come back titled "Deleted video" without a privacy status
    p.items = adminItems_(p.id, 'snippet,status').map(function (it) {
      return {videoId: it.snippet.resourceId.videoId, title: it.snippet.title, privacyStatus: it.status && it.status.privacyStatus};
    });
  });
  return {videos: videos, playlists: playlists};
}
