/** @file Exercise the installed sweep-and-prune package. */
import { prepare, solve } from "@lean-gallery/sweep-and-prune";

// Pack small unsigned words in little-endian order.
const words = (...values) => Uint8Array.from(values.flatMap(n => [n, 0, 0, 0]));
const result = prepare(2, 0, words(0, 0, 2, 2, 1, 1, 3, 3));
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
