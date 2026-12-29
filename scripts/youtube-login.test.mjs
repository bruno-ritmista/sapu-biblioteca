// node --test scripts/youtube-login.test.mjs
// What the login does with its result. The login itself is tested in library-sync.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { login, withToken } from './youtube-login.mjs';

const WRITE = 'https://www.googleapis.com/auth/youtube', READ = WRITE + '.readonly';
const SCRIPT = path.join(import.meta.dirname, 'youtube-login.mjs');

// The browser: logs in at once and, like a real one, keeps a spare connection open
async function visit(address) {
  const q = new URL(address).searchParams, back = q.get('redirect_uri');
  await once(net.connect(new URL(back).port, '127.0.0.1').on('error', () => {}), 'connect');
  await (await fetch(`${back}?${new URLSearchParams({code: 'good', state: q.get('state')})}`)).text();
}

test('login to write: asks for changing videos, and takes exactly that', async () => {
  let asked;
  const logIn = scope => login({clientId: 'client', clientSecret: 'secret', mode: 'write',
    open: address => { asked = new URL(address).searchParams.get('scope'); visit(address); },
    fetchFn: async () => Response.json({access_token: 'access', refresh_token: 'refresh', scope})});
  assert.deepEqual(await logIn(WRITE), {accessToken: 'access', refreshToken: 'refresh'});
  assert.equal(asked, WRITE);
  for (const scope of [READ, `${READ} ${WRITE}`, '']) await assert.rejects(logIn(scope), /must be able to change the channel's videos/);
});

test('login: gives up when nobody logs in', {timeout: 5000}, async () => {
  await assert.rejects(login({clientId: 'client', clientSecret: 'secret', open: () => {}, limit: 20}), /No login/);
});

test('saving: replaces or adds the one line, keeps all others and the line endings', () => {
  assert.equal(withToken('# mine\r\nYT_REFRESH_TOKEN=old\r\nOTHER=a=b\r\n', 'new$&'), '# mine\r\nYT_REFRESH_TOKEN=new$&\r\nOTHER=a=b\r\n');
  assert.equal(withToken('A=1\n\nYT_REFRESH_TOKEN=', 'new'), 'A=1\n\nYT_REFRESH_TOKEN=new');
  assert.equal(withToken('A=1\r\nMY_YT_REFRESH_TOKEN=x', 'new'), 'A=1\r\nMY_YT_REFRESH_TOKEN=x\r\nYT_REFRESH_TOKEN=new\r\n');
  assert.equal(withToken('A=1\n', 'new'), 'A=1\nYT_REFRESH_TOKEN=new\n');
  assert.equal(withToken('', 'new'), 'YT_REFRESH_TOKEN=new\n');
});

// Loaded into the script's process before the script: Google's answers, no browser is opened, and gh only says what it got
const FAKES = `
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
const scope = process.argv[2] === 'read' ? '${READ}' : '${WRITE}';
globalThis.fetch = async url => {
  if (url.startsWith('https://oauth2.googleapis.com/token')) return Response.json({access_token: 'test-access', refresh_token: 'test-refresh', scope});
  if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) return Response.json({items: [{snippet: {title: 'Test channel'}}]});
  throw new Error('unexpected request');
};
childProcess.spawn = () => Object.assign(new EventEmitter(), {unref() {}});
childProcess.spawnSync = (command, args, {input}) => { console.log('\\nran', command, ...args, input.length); return {status: 0}; };
syncBuiltinESMExports();
`;
const ENV = '# mine\r\nYT_CLIENT_ID=test-client\r\nYT_CLIENT_SECRET=test-secret\r\nOTHER=1\r\n';

// Runs the real script in a temporary folder. answer: typed at the question; null: the input is closed.
async function run(mode, answer) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'youtube-login-')), file = path.join(folder, '.env'), fakes = path.join(folder, 'fakes.mjs');
  try {
    fs.writeFileSync(file, ENV);
    fs.writeFileSync(fakes, FAKES);
    const child = spawn(process.execPath, ['--import', pathToFileURL(fakes).href, SCRIPT, mode],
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

test('write: only y stores the login in .env, never at GitHub, and the script ends by itself', async () => {
  const yes = await run('write', 'y');
  assert.match(yes.output, /This login can change the channel "Test channel"\. Is it the library's channel\? \[y\/N\] /);
  assert.equal(yes.env, ENV + 'YT_REFRESH_TOKEN=test-refresh\r\n');
  assert.equal(yes.code, 0);
  assert.doesNotMatch(yes.output, /test-(refresh|access|secret)|^ran /m);
  for (const answer of ['n', '', null]) {
    const no = await run('write', answer);
    assert.equal(no.env, ENV);
    assert.match(no.output, /Nothing was stored/);
    assert.doesNotMatch(no.output, /^ran /m);
    assert.equal(no.code, 1);
  }
});

test('read: stores the login at GitHub, never in .env', async () => {
  const {code, output, env} = await run('read', 'y');
  assert.equal(env, ENV);
  assert.deepEqual(output.match(/^ran .*/gm), ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'].map((name, i) => `ran gh secret set ${name} --env library-sync ${[11, 11, 12][i]}`));
  assert.doesNotMatch(output, /test-(refresh|access|secret)/);
  assert.equal(code, 0);
});

test('without read or write: shows how to use it', () => {
  for (const args of [[], ['both'], ['write', 'read']]) {
    const {status, stderr} = spawnSync(process.execPath, [SCRIPT, ...args], {encoding: 'utf8'});
    assert.equal(status, 2);
    assert.match(stderr, /youtube-login\.mjs read[^]*youtube-login\.mjs write/);
  }
});
