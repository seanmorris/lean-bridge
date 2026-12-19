/** @file Exercise the installed aho-corasick package. */
import { prepare, scan } from "@lean-gallery/aho-corasick";

const utf8 = new TextEncoder();
const result = prepare(Uint8Array.of(0, 0, 0, 0, 3, 0, 0, 0), utf8.encode("cat"));
if(result.tag !== "some") throw Error("Invalid patterns");
try
{
	console.log(scan(result.value, utf8.encode("a cat")).length / 12, "matches");
} finally
{
	result.value.dispose();
}
