#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${OUT_DIR:-"$ROOT_DIR/lib"}"
WRAPPER="$ROOT_DIR/lib/libraw_wrapper.cpp"

if ! command -v emcc >/dev/null 2>&1; then
  echo "emcc was not found. Install and activate the Emscripten SDK first." >&2
  exit 1
fi

if [[ -z "${LIBRAW_INCLUDE_DIR:-}" ]]; then
  echo "Set LIBRAW_INCLUDE_DIR to the directory that contains libraw/libraw.h." >&2
  exit 1
fi

if [[ -z "${LIBRAW_WASM_ARCHIVE:-}" ]]; then
  echo "Set LIBRAW_WASM_ARCHIVE to a LibRaw static archive built with emcc." >&2
  exit 1
fi

if [[ ! -f "$LIBRAW_INCLUDE_DIR/libraw/libraw.h" ]]; then
  echo "Could not find $LIBRAW_INCLUDE_DIR/libraw/libraw.h." >&2
  exit 1
fi

if [[ ! -f "$LIBRAW_WASM_ARCHIVE" ]]; then
  echo "Could not find LibRaw archive: $LIBRAW_WASM_ARCHIVE." >&2
  exit 1
fi

mkdir -p "$OUT_DIR"

flags=(
  "$WRAPPER"
  "$LIBRAW_WASM_ARCHIVE"
  -I"$LIBRAW_INCLUDE_DIR"
  -std=c++17
  -O3
  --bind
  -s MODULARIZE=1
  -s EXPORT_ES6=1
  -s EXPORT_NAME=Module
  -s ENVIRONMENT=web,worker
  -s ALLOW_MEMORY_GROWTH=1
  -s INITIAL_MEMORY=268435456
  -s MAXIMUM_MEMORY=2147483648
  -s FILESYSTEM=0
  -o "$OUT_DIR/libraw.js"
)

if [[ "${ENABLE_PTHREADS:-1}" == "1" ]]; then
  flags+=(-pthread -s USE_PTHREADS=1)
fi

emcc "${flags[@]}"
echo "Wrote $OUT_DIR/libraw.js and $OUT_DIR/libraw.wasm"
