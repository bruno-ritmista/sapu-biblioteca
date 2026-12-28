// Logs in to YouTube once, for scripts/youtube-check.mjs and youtube-set.mjs: shows the channel, asks, and saves the login
// in .env (see "One-time setup" in docs/youtube-settings.md). Never shows the login itself.
// Exit code 0: login saved, 2: nothing saved.
// Usage (repo root, .env with YT_CLIENT_ID and YT_CLIENT_SECRET): node scripts/youtube-login.mjs
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { env, ownChannel, requestToken } from './youtube-api.mjs';

// open(address) shows Google's login page. Google then sends the browser back to a small server on this computer.
// Returns {channel: its name, token: the refresh token}.
export async function login(open, fetch = globalThis.fetch, limit = 5 * 60_000) {
  const [client_id] = env('YT_CLIENT_ID', 'YT_CLIENT_SECRET');
  const state = randomBytes(32).toString('base64url'), code_verifier = randomBytes(32).toString('base64url');
  const server = http.createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const redirect_uri = `http://127.0.0.1:${server.address().port}`;
  let timer;
  try {
    const code = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('No login within 5 minutes. Run the script again.')), limit);
      server.on('request', (req, res) => {
        // fixed texts only: anything on this computer can send a request
        const answer = (status, text) => res.writeHead(status, {'Content-Type': 'text/plain', Connection: 'close'}).end(text);
        const url = URL.parse(req.url, redirect_uri), q = url?.searchParams;
        if (url?.pathname !== '/') return answer(404, 'Not found');
        if (q.get('state') !== state) return answer(400, 'Not the answer to this login');
        res.on('close', () => q.has('code') ? resolve(q.get('code')) : reject(new Error(q.get('error') === 'access_denied'
          ? 'Nothing was saved: access was not allowed in the browser.' : `The login at Google failed: ${q.get('error')}`)));
        answer(200, 'You can close this tab. The result is in the terminal.');
      });
      open('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id, redirect_uri, state, response_type: 'code', scope: 'https://www.googleapis.com/auth/youtube',
        code_challenge: createHash('sha256').update(code_verifier).digest('base64url'), code_challenge_method: 'S256',
        access_type: 'offline', prompt: 'consent select_account',
      }));
    });
    const {access_token, refresh_token} = await requestToken({code, code_verifier, redirect_uri, grant_type: 'authorization_code'}, fetch);
    if (!refresh_token) throw new Error('Google gave no lasting login. Run the script again.');
    return {channel: (await ownChannel(access_token, 'snippet', fetch)).snippet.title, token: refresh_token};
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();  // browsers keep spare connections open: the script would not end
  }
}

// The text of .env with this token; everything else stays as it is.
export function withToken(text, token) {
  const line = `YT_REFRESH_TOKEN=${token}`, old = /^[ \t]*YT_REFRESH_TOKEN[ \t]*=.*/gm, end = text.includes('\r\n') ? '\r\n' : '\n';
  if (old.test(text)) return text.replace(old, () => line);
  return text + (text && !text.endsWith('\n') ? end : '') + line + end;
}

function openBrowser(address) {
  console.log(`Log in with the channel's account. If no browser opens, open this address yourself:\n\n${address}\n`);
  // Windows, without a shell: cmd would cut the address at the first &. Elsewhere this fails, and the printed address is enough.
  spawn('rundll32', ['url.dll,FileProtocolHandler', address], {stdio: 'ignore'}).on('error', () => {}).unref();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href)
  try {
    const {channel, token} = await login(openBrowser);
    const rl = readline.createInterface({input: process.stdin, output: process.stdout});
    // a closed input never answers the question: it counts as no
    const answer = await Promise.race([rl.question(`Save the login for the channel "${channel}"? [y/N] `), once(rl, 'close').then(() => '')]);
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) throw new Error('\nNothing was saved.');
    fs.writeFileSync('.env', withToken(fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '', token));
    console.log('Saved in .env.');
  } catch (e) {
    // exitCode, not process.exit(): exiting while fetch sockets close trips a libuv assertion on Windows
    console.error(e.message);
    process.exitCode = 2;
  }
