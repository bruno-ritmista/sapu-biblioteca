// node --test scripts/youtube-login.test.mjs
// Starts the real local server; Google's side is made up, the browser is a fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { login, withToken } from './youtube-login.mjs';

// set before any call: a real .env in this folder never replaces them
Object.assign(process.env, {YT_CLIENT_ID: 'test-client', YT_CLIENT_SECRET: 'test-secret'});

const json = (body, status = 200) => new Response(JSON.stringify(body), {status});
// Answers the token request and the channel request; sent: the token request's fields
const google = (channel = {items: [{id: 'UC', snippet: {title: 'Test channel'}}]}) => {
  const sent = [];
  return {sent, fetch: async (url, {body}) => {
    if (!url.startsWith('https://oauth2.googleapis.com/token')) return json(channel);
    sent.push(Object.fromEntries(body));
    return json({access_token: 'test-access', refresh_token: 'test-refresh'});
  }};
};
// The browser: gets the login address, then opens the redirect address with these answers, one after the other
const browser = (...answers) => {
  const b = {open: address => { b.address = new URL(address); b.pages = visit(b.address.searchParams); }};
  const visit = async q => {
    const pages = [];
    for (const answer of answers) {
      const {path = '/', ...params} = answer(q.get('state'));
      const res = await fetch(`${q.get('redirect_uri')}${path}?${new URLSearchParams(params)}`);
      pages.push({status: res.status, text: await res.text()});
    }
    return pages;
  };
  return b;
};

test('login: only the right state counts, and the code is exchanged with the matching verifier', async () => {
  const g = google(), b = browser(
    () => ({path: '/favicon.ico'}),
    () => ({path: '//'}),
    () => ({code: 'evil', state: '<b>wrong'}),
    () => ({code: 'evil'}),
    () => ({error: 'access_denied', state: 'wrong'}),
    state => ({code: 'good', state}),
  );
  assert.deepEqual(await login(b.open, g.fetch), {channel: 'Test channel', token: 'test-refresh'});
  const pages = await b.pages;
  assert.deepEqual(pages.map(p => p.status), [404, 404, 400, 400, 400, 200]);
  assert.ok(pages.every(p => !/evil|wrong|good/.test(p.text)));

  const {origin, pathname, searchParams} = b.address, {code_challenge, state, redirect_uri, ...q} = Object.fromEntries(searchParams);
  assert.equal(origin + pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(q, {client_id: 'test-client', response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube',
    code_challenge_method: 'S256', access_type: 'offline', prompt: 'consent select_account'});
  assert.match(redirect_uri, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(g.sent.length, 1);
  const {code_verifier, ...rest} = g.sent[0];
  assert.match(code_verifier, /^[\w-]{43,128}$/);
  assert.equal(createHash('sha256').update(code_verifier).digest('base64url'), code_challenge);
  assert.deepEqual(rest, {client_id: 'test-client', client_secret: 'test-secret', code: 'good', grant_type: 'authorization_code', redirect_uri});
});

const allow = state => ({code: 'good', state});

test('login: a refusal, a login without a channel and a login that never comes end with a clear message', {timeout: 5000}, async () => {
  const g = google();
  await assert.rejects(login(browser(state => ({error: 'access_denied', state})).open, g.fetch), /access was not allowed/);
  await assert.rejects(login(() => {}, g.fetch, 20), /No login/);
  assert.deepEqual(g.sent, []);
  await assert.rejects(login(browser(allow).open, google({}).fetch), /no YouTube channel/);
  await assert.rejects(login(browser(allow).open, async () => json({access_token: 'test-access'})), /no lasting login/);
});

test('saving: replaces or adds the one line, keeps all others and the line endings', () => {
  assert.equal(withToken('# mine\r\nYT_REFRESH_TOKEN=old\r\nOTHER=a=b\r\n', 'new$&'), '# mine\r\nYT_REFRESH_TOKEN=new$&\r\nOTHER=a=b\r\n');
  assert.equal(withToken('A=1\n\nYT_REFRESH_TOKEN=', 'new'), 'A=1\n\nYT_REFRESH_TOKEN=new');
  assert.equal(withToken('A=1\r\nMY_YT_REFRESH_TOKEN=x', 'new'), 'A=1\r\nMY_YT_REFRESH_TOKEN=x\r\nYT_REFRESH_TOKEN=new\r\n');
  assert.equal(withToken('A=1\n', 'new'), 'A=1\nYT_REFRESH_TOKEN=new\n');
  assert.equal(withToken('', 'new'), 'YT_REFRESH_TOKEN=new\n');
});
