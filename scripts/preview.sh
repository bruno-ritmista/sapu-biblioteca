#!/usr/bin/env bash
# Local preview of app.sapucaiu.de with this library at /biblioteca/, built from the working trees
# the same way the two deploys do it (deploy.yml in Sapucaiu-no-Samba/sapucaiu, pages.yml here).
#
#   bash scripts/preview.sh [--wifi] [path to the sapucaiu checkout, default ../sapucaiu]
#
# Needs .env in this repo's root (gitignored) with the line  PLAYLISTS_URL=<Apps Script URL>
# Serves http://127.0.0.1:8765/ until Ctrl+C. Rerun after any change in either repo.
# --wifi serves it on this PC's Wi-Fi address instead, so phones on the same Wi-Fi can open it
# (use that URL on the PC too). The default keeps it on this PC only.
set -euo pipefail
wifi=; [ "${1:-}" = --wifi ] && { wifi=1; shift; }
root=$(cd "$(dirname "$0")/.." && pwd)
app=$(cd "${1:-$root/../sapucaiu}" && pwd)
cd "$root"
url=$(sed -n -E 's/^[[:space:]]*(export[[:space:]]+)?PLAYLISTS_URL[[:space:]]*=[[:space:]]*//p' .env 2>/dev/null | tr -d "\r\"'" | head -n 1 || true)
[ -n "$url" ] || { echo "Missing PLAYLISTS_URL=<Apps Script URL> in .env" >&2; exit 1; }

out=.preview
rm -rf "$out"
mkdir -p "$out/biblioteca/data"

# events app: its tracked and new files as they are in the checkout (never gitignored ones: the server
# lists folders, and with --wifi the whole Wi-Fi can read them), config.js from the live site (public, like on every visit)
git -C "$app" ls-files -z --cached --others --exclude-standard \
  | tar -C "$app" --null --ignore-failed-read -T - -cf - | tar -C "$out" -xf -
curl -fsSL https://app.sapucaiu.de/config.js -o "$out/config.js"
# There is no test database: reads go to the live one, so refuse every write in this local copy.
# verify_pin only answers true/false for the organizer PIN, so Organisator-Modus can still be opened.
cat >> "$out/config.js" <<'EOF'

// Added by scripts/preview.sh (local preview only): reads hit the live database, writes are refused.
const realFetch = window.fetch.bind(window);
const supabaseOrigin = new URL(SUPABASE_URL).origin;
window.fetch = (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  const method = (init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (url.origin === supabaseOrigin && method !== "GET" && method !== "HEAD" && !url.pathname.endsWith("/rpc/verify_pin")) {
    console.warn("Local preview: blocked", method, url.href);
    return Promise.resolve(new Response(JSON.stringify({ message: "Lokale Vorschau: Speichern ist gesperrt." }),
      { status: 403, headers: { "Content-Type": "application/json" } }));
  }
  return realFetch(input, init);
};
EOF

# library: this repo's site/ plus fresh playlists, checked like pages.yml checks them
cp -r site/. "$out/biblioteca/"
curl -fsSL "$url" -o "$out/biblioteca/data/playlists.json"
python -c 'import json, sys
d = json.load(open(sys.argv[1], encoding="utf-8"))
assert isinstance(d, list) and d and all(isinstance(p.get(k), str) for p in d for k in ("id", "title", "kind", "published"))' \
  "$out/biblioteca/data/playlists.json" || { echo "playlists.json from PLAYLISTS_URL is not a list of playlists" >&2; exit 1; }

host=127.0.0.1
if [ -n "$wifi" ]; then
  host=$(powershell -NoProfile -Command 'Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias "WLAN*","Wi-Fi*" -AddressState Preferred -ErrorAction SilentlyContinue | Where-Object IPAddress -notlike "169.254.*" | Select-Object -First 1 -ExpandProperty IPAddress' | tr -d '\r')
  [ -n "$host" ] || { echo "No Wi-Fi IPv4 address found" >&2; exit 1; }
fi
echo "Preview: http://$host:8765/  (library: http://$host:8765/biblioteca/)  Ctrl+C stops it"
python -m http.server 8765 --bind "$host" -d "$out"
