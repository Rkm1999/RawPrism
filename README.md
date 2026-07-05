# RawPrism

RawPrism is a browser-based RAW image viewer for inspecting Bayer CFA channels. It is built for quickly browsing folders of RAW files, comparing color/B&W/CFA views, and exporting selected views without uploading images anywhere.

## Features

- Open a RAW file or a folder of RAW files in the browser.
- Browse images with a Lightroom-style bottom filmstrip.
- Show low-resolution previews first, then switch to fitted full-resolution view.
- Compare Color, R, G, B, and B&W views side by side.
- Keep compare panes synchronized to the same zoom and pan area.
- Toggle metadata and histogram overlays on the preview.
- Adjust global exposure across all preview modes.
- Export selected modes as PNG, WebP, or 16-bit TIFF.
- Export side-by-side compare images as PNG or WebP.

## Supported Files

RawPrism currently filters folder loading to RAW files:

- `.cr2`
- `.cr3`
- `.nef`
- `.arw`
- `.raf`
- `.rw2`
- `.orf`
- `.dng`
- `.raw`

The CFA extraction workflow currently targets standard Bayer sensors. The `G` view averages the two green Bayer phases per 2x2 block. X-Trans, Foveon, and camera-specific reduced RAW formats are not expected to work correctly.

## Running Locally

RawPrism is a static browser app. Serve the project directory from a local HTTP server so the WebAssembly and module worker files can load correctly:

```bash
python3 -m http.server 8080 --bind 127.0.0.1
```

Then open:

```text
http://127.0.0.1:8080/
```

## GitHub Pages

RawPrism can be served directly from GitHub Pages; no build step is required.

After pushing the repository:

1. Open the GitHub repository settings.
2. Go to **Pages**.
3. Set **Source** to **Deploy from a branch**.
4. Select branch **main** and folder **/**.
5. Save.

The site will be published at:

```text
https://rkm1999.github.io/RawPrism/
```

## Tests

Run the command-line regression tests:

```bash
npm test
```

You can also open `tests/synthetic-bayer.html` in the served app to inspect synthetic CFA extraction checks in a browser.

For manual browser performance checks, open `tests/perf-smoke.html` from the served app and choose a real RAW file. It records file-read, RAW decode, metadata, and processed image timings.

## Project Structure

```text
index.html              Main RawPrism browser app
lib/index.js            Browser wrapper around the LibRaw worker
lib/rawWorker.js        Module worker that calls the LibRaw WASM binding
lib/renderWorker.js     Optional OffscreenCanvas worker for full-res pixel rendering
lib/libraw.js           Emscripten-generated LibRaw JavaScript glue
lib/libraw.wasm         Compiled LibRaw WebAssembly module
lib/libraw_wrapper.cpp  C++ binding source used for the WASM build
lib/cfa.js              Standalone CFA extraction helpers used by tests
lib/export.js           Standalone export helpers used by tests
scripts/build-libraw-wasm.sh Guarded helper for rebuilding the LibRaw WASM files
tests/run-tests.mjs     Command-line regression tests
tests/synthetic-bayer.html Browser-based synthetic CFA checks
tests/perf-smoke.html   Browser-based decode/render timing smoke test
```

## Dependencies

RawPrism has no npm runtime dependencies. The app ships with a prebuilt LibRaw WebAssembly runtime in `lib/`.

Third-party runtime components are documented in `THIRD_PARTY_NOTICES.md`.

## Rebuilding LibRaw WASM

The checked-in `lib/libraw.js` and `lib/libraw.wasm` files are prebuilt. If you change `lib/libraw_wrapper.cpp`, rebuild them with an Emscripten-built LibRaw static archive:

```bash
LIBRAW_INCLUDE_DIR=/path/to/libraw/include \
LIBRAW_WASM_ARCHIVE=/path/to/libraw-wasm/libraw.a \
npm run build:libraw
```

Set `ENABLE_PTHREADS=0` if your LibRaw archive was built without pthread support.

## License

RawPrism source code is licensed under the MIT License. See `LICENSE`.

Bundled third-party files keep their own licenses. In particular, LibRaw is distributed under LGPL 2.1 or CDDL 1.0, and the generated Emscripten runtime is available under permissive Emscripten licenses. See `THIRD_PARTY_NOTICES.md` and the license texts in `licenses/`.
