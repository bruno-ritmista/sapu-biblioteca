// Reads from YouTube with a login made by scripts/youtube-login.mjs. Never changes anything there.
// Every error stops the caller. Its text can end up in a public log: only the HTTP status and Google's
// own code and message, never the rest of the answer.

async function ask(what, url, options, fetchFn) {
  const res = await fetchFn(url, options);
  const body = await res.json().catch(() => null);  // its own error would quote the answer
  if (res.ok && body) return body;
  // the login answers {error: code, error_description}, YouTube {error: {code, message, errors: [{reason}]}}
  const e = body?.error, own = body ? [e?.errors?.[0]?.reason ?? e, body.error_description ?? e?.message] : ["the answer can't be read"];
  throw new Error([`${what}: HTTP ${res.status}`, ...own.filter(t => typeof t === 'string')].join(', '));
}

// One request to Google's login: params as in https://developers.google.com/identity/protocols/oauth2/native-app
export async function requestToken(params, fetchFn = fetch) {
  const what = 'The Google login';
  const body = await ask(what, 'https://oauth2.googleapis.com/token', {method: 'POST', body: new URLSearchParams(params)}, fetchFn);
  if (!body.access_token) throw new Error(`${what}: the answer has no access token`);
  return body;
}

const read = (resource, params, accessToken, fetchFn) =>
  ask(`YouTube (${resource})`, `https://www.googleapis.com/youtube/v3/${resource}?${new URLSearchParams(params)}`,
    {headers: {Authorization: `Bearer ${accessToken}`}}, fetchFn);

// The channel the login belongs to
export async function ownChannel(part, accessToken, fetchFn = fetch) {
  const {items} = await read('channels', {part, mine: true}, accessToken, fetchFn);
  if (!items?.[0]) throw new Error('This login has no YouTube channel: log in again with the channel account');
  return items[0];
}

// Every item of a list, from all its pages
export async function readAll(resource, params, accessToken, fetchFn = fetch) {
  const all = [];
  let pageToken;
  do {
    const page = await read(resource, {...params, maxResults: 50, ...pageToken && {pageToken}}, accessToken, fetchFn);
    if (!Array.isArray(page.items)) throw new Error(`YouTube (${resource}): the answer has no list of items`);
    all.push(...page.items);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return all;
}
