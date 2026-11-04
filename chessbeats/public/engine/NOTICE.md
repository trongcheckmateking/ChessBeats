# Stockfish engine notice

This folder contains the **Stockfish 19 lite single-threaded WebAssembly build** distributed by `stockfish` / `stockfish.js` 19.0.1. The JavaScript loader `stockfish-19-lite-single.js` and matching `stockfish-19-lite-single.wasm` binary are served together from this directory.

- Engine: Stockfish 19, Copyright (C) 2004–2026 the Stockfish developers.
- JavaScript/WASM distribution: https://github.com/nmrugg/stockfish.js
- Upstream engine source: https://github.com/official-stockfish/Stockfish
- License: GNU General Public License version 3 or later. The license text is in [`Copying.txt`](./Copying.txt).

Stockfish is a separate program; ChessBeats communicates with it through UCI in a browser Web Worker. When you redistribute this application, preserve these notices and satisfy GPLv3 source-code and corresponding-source obligations for the exact Stockfish build you distribute.
