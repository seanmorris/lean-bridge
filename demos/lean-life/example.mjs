/** @file Advance a blinker with the installed Lean package. */
import { step } from "@lean-gallery/life";

const cells = Uint8Array.of(
	0, 0, 0,
	1, 1, 1,
	0, 0, 0,
);
const result = step(3, 3, cells);
console.log(result);
