#!/usr/bin/env bash
# Local preview of app.sapucaiu.de with this library at /biblioteca/, built from the working trees
# the same way the two deploys do it (deploy.yml in Sapucaiu-no-Samba/sapucaiu, pages.yml here).
#
#   bash scripts/preview.sh [path to the sapucaiu checkout, default ../sapucaiu]
#
# Needs .env in this repo's root (gitignored) with the line  PLAYLISTS_URL=<Apps Script URL>
# Serves http://127.0.0.1:8765/ until Ctrl+C. Rerun after any change in either repo.
set -euo pipefail
cd "$(dirname "$0")/.."
app=$(cd "${1:-../sapucaiu}" && pwd)
url=$(sed -n 's/^PLAYLISTS_URL=//p' .env 2>/dev/null | tr -d '\r"' | head -n 1)
[ -n "$url" ] || { echo "Missing PLAYLISTS_URL=<Apps Script URL> in .env" >&2; exit 1; }

out=.preview
rm -rf "$out"
mkdir -p "$out/biblioteca/data"

# events app: his files as they are in the checkout, config.js from the live site (public, like on every visit)
cp -r "$app/." "$out/"
rm -rf "$out/.git"
curl -fsSL https://app.sapucaiu.de/config.js -o "$out/config.js"
# There is no test database: reads go to the live one, so refuse every write in this local copy.
# verify_pin only answers true/false for the organizer PIN, so Organisator-Modus can still be opened.
cat >> "$out/config.js" <<'EOF'

// Added by scripts/preview.sh (local preview only): reads hit the live database, writes are refused.
const realFetch = window.fetch.bind(window);
window.fetch = (input, init = {}) => {
  const url = String(input instanceof Request ? input.url : input);
  const method = (init.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (url.startsWith(SUPABASE_URL) && method !== "GET" && method !== "HEAD" && !url.includes("/rpc/verify_pin")) {
    console.warn("Local preview: blocked", method, url);
    return Promise.resolve(new Response(JSON.stringify({ message: "Lokale Vorschau: Speichern ist gesperrt." }),
      { status: 403, headers: { "Content-Type": "application/json" } }));
  }
  return realFetch(input, init);
};
EOF

# library: this repo's site/ plus fresh playlists, as pages.yml builds it
cp -r site/. "$out/biblioteca/"
curl -fsSL "$url" -o "$out/biblioteca/data/playlists.json"

# HOST=wifi serves it on this PC's Wi-Fi address instead, so phones on the same Wi-Fi can open it (use that URL on the PC too).
# The default keeps it on this PC only.
host=${HOST:-127.0.0.1}
if [ "$host" = wifi ]; then
  host=$(powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 -InterfaceAlias 'WLAN','Wi-Fi' -ErrorAction SilentlyContinue)[0].IPAddress" | tr -d '\r')
  [ -n "$host" ] || { echo "No Wi-Fi IPv4 address found" >&2; exit 1; }
fi
echo "Preview: http://$host:8765/  (library: http://$host:8765/biblioteca/)  Ctrl+C stops it"
python -m http.server 8765 --bind "$host" -d "$out"
