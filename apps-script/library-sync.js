/**
 * Sends the channel's videos and playlists to the library's database (supabase/library.sql).
 *
 * Runs as the channel's account, so it sees unlisted videos. Every hour by itself, and at once when
 * someone opens the web app's address with ?sync=1. The doGet that answers it is only in the running
 * Apps Script project, not in this repo any more. It must stay there until the sync is replaced.
 * New videos and playlists arrive in the table as drafts. Missing ones are only marked (on_youtube = false)
 * and stay on the page until the maintainer hides them. It never changes anything on YouTube.
 *
 * Setup, in the channel account's Apps Script project:
 *  1. Add this file. Leave the project's doGet as it is: it answers ?sync=1. The project needs the service
 *     "YouTube Data API v3" (Services (+), identifier: YouTube) and is deployed as a web app
 *     (Execute as: Me, Access: Anyone).
 *  2. Project Settings -> Script Properties: SUPABASE_URL (https://....supabase.co),
 *     SUPABASE_KEY (the publishable key) and SYNC_TOKEN (see supabase/library.sql).
 *  3. Run librarySync once by hand and approve the access it asks for.
 *  4. Triggers -> Add Trigger -> librarySync, Time-driven, Hour timer, Every hour.
 *  5. Deploy -> Manage deployments -> New version (never a new deployment: the address would change).
 */
function librarySync() {
  // one run at a time: a slower run with an older list must not overwrite a newer one
  const lock = LockService.getScriptLock();
  lock.waitLock(60000);
  try {
    // any YouTube error stops here, before the database: a partial list would mark the rest as missing
    const items = libraryItems();
    const props = PropertiesService.getScriptProperties();
    const res = UrlFetchApp.fetch(props.getProperty('SUPABASE_URL') + '/rest/v1/rpc/library_sync', {
      method: 'post',
      contentType: 'application/json',
      headers: {apikey: props.getProperty('SUPABASE_KEY')},
      payload: JSON.stringify({p_token: props.getProperty('SYNC_TOKEN'), p_items: items})
    }); // throws on an error answer; Google then emails the account about the failed run
    const rows = JSON.parse(res.getContentText());
    libraryBackup(rows, props);
    // counts only: whoever has the address can read this
    return items.length + ' on YouTube, '
      + rows.filter(function (r) { return r.status === 'draft'; }).length + ' drafts waiting, '
      + rows.filter(function (r) { return r.status === 'published' && r.youtube_id && !r.on_youtube; }).length
      + ' published but missing on YouTube';
  } finally {
    lock.releaseLock();
  }
}

// Every public or unlisted playlist (not empty) and video: [{id, kind, title, published}]
function libraryItems() {
  const out = [];
  const visible = function (i) { return ['public', 'unlisted'].indexOf(i.status.privacyStatus) >= 0; };
  eachPage(function (token) {
    return YouTube.Playlists.list('snippet,contentDetails,status', {mine: true, maxResults: 50, pageToken: token});
  }, function (p) {
    if (visible(p) && p.contentDetails.itemCount)
      out.push({id: p.id, kind: 'playlist', title: p.snippet.title, published: p.snippet.publishedAt});
  });
  const uploads = YouTube.Channels.list('contentDetails', {mine: true}).items[0].contentDetails.relatedPlaylists.uploads;
  eachPage(function (token) {
    return YouTube.PlaylistItems.list('snippet,contentDetails,status', {playlistId: uploads, maxResults: 50, pageToken: token});
  }, function (v) {
    if (visible(v))
      out.push({id: v.contentDetails.videoId, kind: 'video', title: v.snippet.title,
        published: v.contentDetails.videoPublishedAt || v.snippet.publishedAt});
  });
  return out;
}

function eachPage(list, use) {
  let token;
  do {
    const res = list(token);
    (res.items || []).forEach(use);
    token = res.nextPageToken;
  } while (token);
}

// Once a week the whole table as a file in this account's Drive: Supabase's free plan has no backups
function libraryBackup(rows, props) {
  if (Date.now() - Number(props.getProperty('LAST_BACKUP')) < 7 * 24 * 60 * 60 * 1000) return;
  const name = 'Library backups';
  const found = DriveApp.getFoldersByName(name);
  (found.hasNext() ? found.next() : DriveApp.createFolder(name))
    .createFile('library-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(rows, null, 1), 'application/json');
  props.setProperty('LAST_BACKUP', String(Date.now()));
}
