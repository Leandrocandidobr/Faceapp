#!/usr/bin/env bash
# Gera uma versão de página única (sem servidor) para a prévia no visualizador do Claude.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf preview-dist && mkdir -p preview-dist
npx esbuild preview/main.tsx --bundle --minify --format=iife --target=es2020 \
  --jsx=automatic --loader:.woff2=file --loader:.woff=file --asset-names=fonts/[name]-[hash] \
  --alias:next/link=./preview/shims/link.tsx --alias:next/navigation=./preview/shims/navigation.ts \
  --define:process.env.NODE_ENV='"production"' --define:process.env.NEXT_PUBLIC_BASE_PATH='"."' \
  --define:process.env.NEXT_PUBLIC_PREVIEW='"1"' \
  --outfile=preview-dist/app.js --log-level=warning
npx @tailwindcss/cli -i src/app/globals.css -o preview-dist/tw.css --minify 2>/dev/null
cp -r public/mediapipe public/demo public/icons preview-dist/
cp preview/index.html preview-dist/index.html
cd preview-dist/mediapipe
mv face_mesh.binarypb face_mesh.binarypb.txt
mv face_mesh_solution_packed_assets.data face_mesh_solution_packed_assets.data.txt
rm -f face_mesh_solution_simd_wasm_bin.data
