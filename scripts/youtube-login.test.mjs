// node --test scripts/youtube-login.test.mjs
// Starts the real local server; Google's side is made up, the browser is a fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

// Loaded into the script's process before the script: Google's answers, and no browser is opened
const FAKES = `
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
globalThis.fetch = async url => {
  if (url.startsWith('https://oauth2.googleapis.com/token')) return Response.json({access_token: 'test-access', refresh_token: 'test-refresh'});
  if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) return Response.json({items: [{snippet: {title: 'Test channel'}}]});
  throw new Error('unexpected request');
};
childProcess.spawn = () => Object.assign(new EventEmitter(), {unref() {}});
syncBuiltinESMExports();
`;
// The browser instead: logs in at once and, like a real one, keeps a spare connection open
async function visit(address) {
  const q = new URL(address).searchParams, back = q.get('redirect_uri');
  await once(net.connect(new URL(back).port, '127.0.0.1').on('error', () => {}), 'connect');
  await (await fetch(`${back}?${new URLSearchParams({code: 'good', state: q.get('state')})}`)).text();
}
const ENV = '# mine\r\nYT_CLIENT_ID=test-client\r\nYT_CLIENT_SECRET=test-secret\r\nOTHER=1\r\n';

// Runs the real script in a temporary folder. answer: typed at the question; null: the input is closed.
async function run(answer) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-login-')), file = path.join(folder, '.env'), fakes = path.join(folder, 'fakes.mjs');
  try {
    fs.writeFileSync(file, ENV);
    fs.writeFileSync(fakes, FAKES);
    const child = spawn(process.execPath, ['--import', pathToFileURL(fakes).href, path.join(import.meta.dirname, 'youtube-login.mjs')],
      {cwd: folder, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(YT_|NODE_)/.test(k)))});
    let output = '', visited, asked = false;
    if (answer === null) child.stdin.end();
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', text => {
      output += text;
      const [, address] = /^(https:\S+)\n/m.exec(output) ?? [];
      if (address) visited ??= visit(address);
      if (answer !== null && !asked && output.includes('[y/N]')) { asked = true; child.stdin.write(answer + '\n'); }  // left open: the script must end by itself
    });
    const timer = setTimeout(() => child.kill(), 10_000);
    const [code] = await once(child, 'close');  // null: killed
    clearTimeout(timer);
    await visited;
    return {code, output, env: fs.readFileSync(file, 'utf8')};
  } finally { fs.rmSync(folder, {recursive: true, force: true}); }
}

test('the script: asks with the channel name, only y saves, and it ends by itself', async () => {
  const yes = await run('y');
  assert.match(yes.output, /Save the login for the channel "Test channel"\? \[y\/N\] /);
  assert.equal(yes.env, ENV + 'YT_REFRESH_TOKEN=test-refresh\r\n');
  assert.equal(yes.code, 0);
  assert.doesNotMatch(yes.output, /test-(refresh|access|secret)/);
  for (const answer of ['n', '', null]) {
    const no = await run(answer);
    assert.equal(no.env, ENV);
    assert.match(no.output, /Nothing was saved/);
    assert.equal(no.code, 2);
  }
});
