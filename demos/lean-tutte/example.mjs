/** @file Exercise the installed tutte package. */
import { check, flags } from "@lean-gallery/tutte";

const words = (...values) => Uint8Array.from(values.flatMap(n => [n, 0, 0, 0]));
const report = check(1, 1, words(1, 0), words(0, 0, 1, 0, 1));
if(report.tag !== "some") throw Error("Invalid certificate");
try
{
	console.log("Tiling:", flags(report.value)[0] === 1);
} finally
{
	report.value.dispose();
}
