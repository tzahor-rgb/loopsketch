#!/usr/bin/env bash
# Puts everything about this app into two files, so that it can be brought back without GitHub or npm.
# Run after "npm ci" and "npm run build": bash scripts/archive.sh <new, empty folder for the result>
# It only adds files and never deletes any.
set -euo pipefail
cd "$(dirname "$0")/.."
name=Sketcher-27 site=dist version=v$(node -p "require('./package.json').version")
mkdir "$1"; out=$(cd "$1" && pwd); dir=$out/$name-$version
mkdir -p "$dir/source" "$dir/site"
git archive HEAD | tar -x -C "$dir/source"
git bundle create -q "$dir/history.bundle" HEAD
tar -c -C "$site" --exclude=./.git . | tar -x -C "$dir/site"
cp TROUBLESHOOTING.md "$dir/"
# Outside the app its links have to name the site.
sed 's#href="\./#href="https://tzahor-rgb.github.io/loopsketch/#g' "$site/help.html" > "$dir/help-hebrew.html"
cat > "$dir/START-HERE.txt" <<T
Sketcher 27 $version, commit $(git rev-parse HEAD), archived $(date -u +%F)

help-hebrew.html      For the owner: what to do when something does not work.
TROUBLESHOOTING.md    For a developer or an AI assistant: read this first.
site/                 The finished app. Put these files on any HTTPS web server and it runs. No build needed.
source/               The complete source code, with sounds, icons and tests.
history.bundle        The complete history. "git clone history.bundle app" makes a repository of it.
SHA256SUMS            To check that nothing is damaged: "sha256sum -c SHA256SUMS".

$name-$version-build-tools-linux-x64.zip (a file of its own) holds node_modules, for the day npm no longer has these
versions. Unzip it into source/. It was made with Node $(node -v) on Linux x64. It is not needed to run the app.
T
(cd "$dir" && find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > "$out/sums" && mv "$out/sums" SHA256SUMS)
(cd "$out" && zip -qr "$name-$version.zip" "$name-$version")
zip -qry "$out/$name-$version-build-tools-linux-x64.zip" node_modules
ls -la "$out"
