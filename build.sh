#!/bin/bash
# Продакшен-сборка: все модули и three упаковываются в один dist/app.min.js,
# а dist/index.html грузит его вместо importmap и череды из ~30 модулей.
# Исходники не трогаются: дев-стенд продолжает есть src/*.js по одному файлу.
# Раздача gzip настраивается на сервере (см. dist/index.html рядом с ассетами);
# сами glb/webp/m4a в dist не копируются — их кладут рядом при выкладке.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p dist

# Алиасы повторяют importmap из index.html: esbuild его сам не читает.
npx --yes esbuild src/boot.js --bundle --format=esm --minify \
  --alias:three=./assets/three/three.module.js \
  --alias:three/addons/environments/RoomEnvironment.js=./assets/three/addons/environments/RoomEnvironment.js \
  --alias:three/addons/loaders/DRACOLoader.js=./assets/three/addons/loaders/DRACOLoader.js \
  --alias:three/addons/loaders/GLTFLoader.js=./assets/three/addons/loaders/GLTFLoader.js \
  --alias:three/addons/utils/BufferGeometryUtils.js=./assets/three/addons/utils/BufferGeometryUtils.js \
  --outfile=dist/app.min.js

# Разметка та же, только импорт карты и модульного бутстрапа заменяется одним файлом.
sed -e '/<script type="importmap">/,/<\/script>/d' \
    -e 's#src="src/boot.js"#src="app.min.js"#' \
    index.html > dist/index.html
cp -R styles dist/styles

grep -q 'app.min.js' dist/index.html || { echo "index.html изменился: замена не сработала"; exit 1; }

raw=$(wc -c < dist/app.min.js | tr -d ' ')
gzip -kf9 dist/app.min.js
gz=$(wc -c < dist/app.min.js.gz | tr -d ' ')
echo "app.min.js: ${raw} Б, в gzip: ${gz} Б"
