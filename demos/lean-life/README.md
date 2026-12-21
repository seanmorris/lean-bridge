# Conway’s Game of Life

Choose a pattern, press **Step** to advance one generation, or press **Play** to run continuously. Click or drag across the board to draw. Start on a live cell to erase. Keyboard users can focus the board, move with the arrow keys, and toggle a cell with Space or Enter. Editing pauses playback and starts a new generation zero. **Restart** restores that board, even for a random pattern.

The gold box marks the eight neighbors of the selected cell. Turn on **Preview changes** to see births (+) and deaths (−) before stepping. The inspector reads the outcome from the same Lean result that becomes the next board.

## Package contract

`step(width, height, cells)` takes two positive UInt16 dimensions and a row-major Uint8Array with exactly one byte per cell. A zero means dead and a one means alive. The result is a new Uint8Array with the same dimensions. Invalid dimensions, length, or cell values raise a typed error. The [example](example.mjs) turns a horizontal blinker into a vertical one.

All updates read the previous generation. A dead cell becomes live with exactly three live neighbors. A live cell survives with two or three. Positions beyond the board contribute zero. One generation takes time and output space proportional to the number of cells.

[Life.lean](Life.lean) computes the board. [Proof.lean](Proof.lean) checks the exported operation for valid inputs, the birth and survival rules, dead exterior cells, a stable block, and a period-two blinker. The browser owns drawing, controls, pattern placement, and playback timing.

## Verification

From the repository root with the [pinned toolchain](../packages.md#rebuild):

```sh
bash demos/lean-life/build.sh --proof-only
node --test demos/lean-life/test.mjs
```

The tests compare the generated package with an independent JavaScript implementation that counts contributions from live cells, including all 512 possible 3 × 3 boards. The browser benchmark measures a generation on a fixed 40 × 24 board, including the package call and excluding rendering.
