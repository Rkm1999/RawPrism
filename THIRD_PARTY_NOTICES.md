# Third-Party Notices

RawPrism includes third-party runtime files that are not covered by the RawPrism MIT License.

## LibRaw

Files:

- `lib/libraw.js`
- `lib/libraw.wasm`

LibRaw is distributed under LGPL 2.1 or CDDL 1.0. LibRaw's official licensing page states that applications may choose the license that better suits their needs.
The project C++ binding source in `lib/libraw_wrapper.cpp` links against LibRaw when rebuilding the checked-in WebAssembly runtime.

Project:

- https://www.libraw.org/
- https://github.com/LibRaw/LibRaw

License references:

- `licenses/LibRaw-LICENSE.CDDL`
- `licenses/LibRaw-LICENSE.LGPL`
- https://www.libraw.org/about
- https://github.com/LibRaw/LibRaw/blob/master/COPYRIGHT

## Emscripten Runtime

`lib/libraw.js` contains Emscripten-generated JavaScript glue code. Emscripten is distributed under the MIT License and the University of Illinois/NCSA Open Source License.

Project:

- https://emscripten.org/
- https://github.com/emscripten-core/emscripten

License reference:

- `licenses/Emscripten-LICENSE`
- https://emscripten.org/docs/introducing_emscripten/emscripten_license.html
