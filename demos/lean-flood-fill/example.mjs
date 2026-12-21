/** @file Exercise the installed flood-fill package. */
import { reach } from "@lean-gallery/flood-fill";

// 0 → 1, with both vertices and the edge enabled.
const words = (...values) => Uint8Array.from(values.flatMap(n => [n, 0, 0, 0]));
const result = reach(0, words(0, 1, 1), words(1), words(1, 1), words(1));
if(result.tag !== "some") throw Error("Invalid graph");
console.log([...new Uint32Array(result.value.buffer, result.value.byteOffset, result.value.length / 4)]);
