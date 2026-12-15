#!/bin/bash
# One version number for every BuildersPro app: iPhone/iPad web app, Mac Command Center, native App Store app.
w=$(grep -o "^var APP_VERSION = '[^']*'" index.html | cut -d"'" -f2)
d=$(grep -o "^var APP_VERSION = '[^']*'" desktop.html | cut -d"'" -f2)
n=$(grep -o 'MARKETING_VERSION: "[^"]*"' native/project.yml | cut -d'"' -f2)
echo "field app $w | command center $d | native app $n"
[ "$w" = "$d" ] && [ "$w" = "$n" ] || { echo "VERSION MISMATCH"; exit 1; }
# v6.9.75: build number in the apps matches the native build number
b=$(grep -o "^var APP_BUILD = '[^']*'" index.html | cut -d"'" -f2)
nb=$(grep -o 'CURRENT_PROJECT_VERSION: "[^"]*"' native/project.yml | cut -d'"' -f2)
echo "build: apps $b | native $nb"
for f in desktop.html beta/index.html beta/desktop.html; do [ "$(grep -o "^var APP_BUILD = '[^']*'" $f | cut -d"'" -f2)" = "$b" ] || { echo "BUILD MISMATCH in $f"; exit 1; }; done
[ "$b" = "$nb" ] || { echo "BUILD MISMATCH"; exit 1; }
