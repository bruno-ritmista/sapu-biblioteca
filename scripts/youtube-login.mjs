// Logs in to YouTube with the channel account. Run by hand, once, and again when the login has expired.
//  - read: for the hourly sync. Can only read, stored as secrets of the GitHub environment "library-sync". Needs gh, logged in.
//    Setup: "Setting up the YouTube sync" in docs/usage.md.
//  - write: for the settings scripts. Can change videos and playlists, stored in .env. Setup: docs/youtube-settings.md.
// Needs YT_CLIENT_ID and YT_CLIENT_SECRET (a .env in the repo folder, or node --env-file=...).
// Never prints the login or a secret.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import readline from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { ownChannel, requestToken } from './youtube-api.mjs';

const SCOPES = {read: 'https://www.googleapis.com/auth/youtube.readonly', write: 'https://www.googleapis.com/auth/youtube'};
const ENVIRONMENT = 'library-sync';

// Google's login for desktop programs: the browser comes back to a small server on this computer.
// open(address) opens the browser. Returns {accessToken, refreshToken}.
export async function login({clientId, clientSecret, open, mode = 'read', limit = 5 * 60_000, fetchFn = fetch}) {
  const random = () => crypto.randomBytes(32).toString('base64url');
  const state = random(), verifier = random();  // so that nobody else can answer, or use the answer
  const server = http.createServer();
  try {
    await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
    const redirect_uri = `http://127.0.0.1:${server.address().port}`;
    const answer = new Promise((done, fail) => server.on('request', (req, res) => {
      const {pathname, searchParams: q} = new URL(req.url, redirect_uri);
      if (pathname !== '/') { res.writeHead(404).end(); return; }  // the browser also asks for an icon
      const code = q.get('code');
      const problem = q.get('state') !== state ? 'The answer has a wrong state, so it does not belong to this login. Run the script again.'
        : q.has('error') || !code ? `Google did not log you in: ${q.get('error') ?? 'no code'}` : null;
      res.once('close', () => { if (problem) fail(new Error(problem)); else done(code); });  // once the browser has the page
      res.writeHead(problem ? 400 : 200, {'Content-Type': 'text/plain', Connection: 'close'})
        .end(`${problem ? 'The login failed.' : 'Done.'} Close this tab and go back to the terminal.`);
    }));
    const late = new Promise((_, fail) => setTimeout(() => fail(new Error('No login within 5 minutes. Run the script again.')), limit).unref());
    open(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: clientId, redirect_uri, response_type: 'code', scope: SCOPES[mode], state,
      code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      access_type: 'offline', prompt: 'consent',  // both: otherwise Google gives no lasting login
    })}`);
    const token = await requestToken({client_id: clientId, client_secret: clientSecret, code: await Promise.race([answer, late]),
      code_verifier: verifier, grant_type: 'authorization_code', redirect_uri}, fetchFn);
    if (token.scope !== SCOPES[mode])
      throw new Error(`The login must be able to ${mode === 'read' ? 'only read from YouTube' : "change the channel's videos"}, nothing less and nothing more. If Google shows a box to tick, tick it. Nothing was stored.`);
    if (!token.refresh_token) throw new Error('Google gave no lasting login. Nothing was stored.');
    return {accessToken: token.access_token, refreshToken: token.refresh_token};
  } finally {
    server.close();
    server.closeAllConnections();  // browsers open spare ones: the script would wait for them
  }
}

function openBrowser(address) {
  console.log(`Log in with the channel account. If the browser doesn't open, open this address:\n\n${address}\n`);
  // not "cmd /c start": it would cut the address off at the first &
  const [command, ...args] = {win32: ['rundll32', 'url.dll,FileProtocolHandler'], darwin: ['open']}[process.platform] ?? ['xdg-open'];
  spawn(command, [...args, address], {stdio: 'ignore'}).on('error', () => {}).unref();  // the address is on the screen
}

// The text of .env with this login; everything else stays as it is
export function withToken(text, token) {
  const line = `YT_REFRESH_TOKEN=${token}`, old = /^[ \t]*YT_REFRESH_TOKEN[ \t]*=.*/gm, end = text.includes('\r\n') ? '\r\n' : '\n';
  if (old.test(text)) return text.replace(old, () => line);
  return text + (text && !text.endsWith('\n') ? end : '') + line + end;
}

async function main(mode) {
  try { process.loadEnvFile('.env'); } catch {}  // the variables may also come from the environment
  const {YT_CLIENT_ID: clientId, YT_CLIENT_SECRET: clientSecret} = process.env;
  if (!clientId || !clientSecret) throw new Error('Set YT_CLIENT_ID and YT_CLIENT_SECRET in .env (see "Setting up the YouTube sync" in docs/usage.md).');
  const {accessToken, refreshToken} = await login({clientId, clientSecret, open: openBrowser, mode});

  // another account's list would mark the whole library as missing
  const {snippet} = await ownChannel('snippet', accessToken);
  const rl = readline.createInterface({input: process.stdin, output: process.stdout});
  const closed = new Promise(done => rl.once('close', () => done('')));  // a closed input never answers: it counts as no
  const question = `This login ${mode === 'read' ? 'reads' : 'can change'} the channel "${snippet.title}". Is it the library's channel? [y/N] `;
  const yes = /^y(es)?$/i.test((await Promise.race([rl.question(question), closed])).trim());
  rl.close();
  if (!yes) { console.log('Nothing was stored.'); process.exitCode = 1; return; }

  if (mode === 'write') {
    fs.writeFileSync('.env', withToken(fs.existsSync('.env') ? fs.readFileSync('.env', 'utf8') : '', refreshToken));
    console.log('Stored in .env.');
    return;
  }
  for (const [name, value] of Object.entries({YT_CLIENT_ID: clientId, YT_CLIENT_SECRET: clientSecret, YT_REFRESH_TOKEN: refreshToken})) {
    // the value goes in through stdin: as an argument, other programs could see it
    const {status, error} = spawnSync('gh', ['secret', 'set', name, '--env', ENVIRONMENT], {input: value, stdio: ['pipe', 'inherit', 'inherit']});
    if (status !== 0) throw new Error(`${name} could not be stored${error ? ` (${error.message})` : ''}. Is gh installed and logged in, and does the environment "${ENVIRONMENT}" exist? Then run this again.`);
  }
  console.log(`Stored in the GitHub environment "${ENVIRONMENT}".`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...more] = process.argv.slice(2);
  if (more.length || !['read', 'write'].includes(mode)) {
    console.error(`Usage (repo root), one of:
  node scripts/youtube-login.mjs read    for the hourly sync
  node scripts/youtube-login.mjs write   for the YouTube settings scripts`);
    process.exitCode = 2;
  } else await main(mode).catch(e => { console.error(e.message); process.exitCode = 1; });
}
