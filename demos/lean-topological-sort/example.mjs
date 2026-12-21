/** @file Exercise the installed topological-sort package. */
import { prepare, solve } from "@lean-gallery/topological-sort";

// Pack small unsigned words in little-endian order.
const words = (...values) => Uint8Array.from(values.flatMap(n => [n, 0, 0, 0]));
const result = prepare(3, words(0, 1, 1, 2));
if(result.tag !== "some") throw Error("Invalid input");
try
{
	const bytes = solve(result.value);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
	console.log(Array.from({ length: bytes.length / 4 }, (_, i) => view.getUint32(i * 4, true)));
} finally
{
	result.value.dispose();
}
