/**
 * Admin bridge for scripts/youtube-check.mjs and scripts/youtube-set.mjs (Google Apps Script web app).
 *
 * Same Apps Script project and /exec URL as the sync (library-sync.js, channel account). The running project
 * also has a doGet that starts the sync when the URL is opened with ?sync=1. It is not in this repo any more,
 * and it must stay in the project until the sync is replaced.
 * doPost here reads and updates the channel's videos and playlists. All rule logic is local; this file only checks the token and calls the API.
 *
 * Setup: Project Settings -> Script properties -> ADMIN_TOKEN = a long random string.
 * The project must be allowed to change YouTube, not only to read it: see "One-time setup" in docs/youtube-settings.md.
 * After every edit: Deploy -> Manage deployments -> edit the existing deployment -> New version
 * (keeps the /exec URL).
 *
 * POST {token, action: "dump"}   -> {videos: [Video], playlists: [Playlist + items]}
 * POST {token, action: "dump", only: {videos: [id], playlists: [id]}}
 *                                -> the same for these ids, with empty items: costs far less quota
 * POST {token, action: "update", videos: [{id, part, resource}], playlists: [...]}
 *                                -> {videos: [{id, ok, error}], playlists: [...]}
 */
function doPost(e) {
  let out;
  try {
    const body = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('ADMIN_TOKEN');
    if (!token || body.token !== token) out = {error: 'forbidden'};  // !token: unset must not let {token: null} in
    else if (body.action === 'dump') out = body.only ? adminRead_(body.only) : adminDump_();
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

function adminVideos_(ids) {
  const videos = [];
  for (let i = 0; i < ids.length; i += 50)
    videos.push.apply(videos, YouTube.Videos.list('snippet,status,paidProductPlacementDetails,localizations', {id: ids.slice(i, i + 50).join(','), maxResults: 50}).items || []);
  return videos;
}

function adminRead_(only) {
  const ids = only.playlists, playlists = [];
  for (let i = 0; i < ids.length; i += 50)
    playlists.push.apply(playlists, YouTube.Playlists.list('snippet,status,contentDetails,localizations', {id: ids.slice(i, i + 50).join(','), maxResults: 50}).items || []);
  playlists.forEach(function (p) { p.items = []; });
  return {videos: adminVideos_(only.videos), playlists: playlists};
}

function adminDump_() {
  // the uploads playlist lists private and unlisted uploads too, because the owner is signed in
  const uploads = YouTube.Channels.list('contentDetails', {mine: true}).items[0].contentDetails.relatedPlaylists.uploads;
  const ids = adminItems_(uploads, 'contentDetails').map(function (it) { return it.contentDetails.videoId; });
  const playlists = adminAll_(function (t) {
    return YouTube.Playlists.list('snippet,status,contentDetails,localizations', {mine: true, maxResults: 50, pageToken: t});
  });
  playlists.forEach(function (p) {
    // deleted videos come back titled "Deleted video" without a privacy status
    p.items = adminItems_(p.id, 'snippet,status').map(function (it) {
      return {videoId: it.snippet.resourceId.videoId, title: it.snippet.title, privacyStatus: it.status && it.status.privacyStatus};
    });
  });
  return {videos: adminVideos_(ids), playlists: playlists};
}
