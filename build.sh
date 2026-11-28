#!/usr/bin/env bash
# Clean production build into dist/ (static files for GitHub Pages).
#   ./build.sh                                   -> builds for https://lokendra-builds.github.io/YUDDH-3D/
#   ./build.sh https://name.github.io/repo/      -> builds for another site URL
# Needs Node.js (uses npx esbuild for minifying).
set -euo pipefail
cd "$(dirname "$0")"
SITE_URL="${1:-https://lokendra-builds.github.io/YUDDH-3D/}"
[[ "$SITE_URL" == */ ]] || SITE_URL="$SITE_URL/"
OUT=dist
ESBUILD="npx --yes esbuild@0.28.2"

rm -rf "$OUT"
mkdir -p "$OUT"

# static site files
cp index.html style.css favicon.svg og-image.jpg manifest.webmanifest robots.txt sitemap.xml llms.txt THIRD_PARTY_LICENSES.md "$OUT"/
touch "$OUT/.nojekyll"
cp -r icons assets "$OUT"/
mkdir -p "$OUT/vendor" && cp vendor/LICENSE-three.txt "$OUT/vendor/"

# only the JS modules the game actually imports, minified (ES modules kept as-is, no bundling)
for f in $(node tools/trace-imports.mjs .); do
  mkdir -p "$OUT/$(dirname "$f")"
  $ESBUILD "$f" --minify --legal-comments=inline --log-level=warning --outfile="$OUT/$f"
done
$ESBUILD style.css --minify --log-level=warning --outfile="$OUT/style.css"

# real site URL into canonical / OG / sitemap / robots / llms.txt
for f in index.html robots.txt sitemap.xml llms.txt; do
  sed -i "s#https://lokendra-builds.github.io/YUDDH-3D/#${SITE_URL}#g" "$OUT/$f"
done

echo "Built $OUT/ for $SITE_URL  ($(du -sh "$OUT" | cut -f1), $(find "$OUT" -type f | wc -l) files)"
