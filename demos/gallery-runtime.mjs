/** @file Check the browser runtime before compilation and after offline npm installation. */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Compare both files with the hashes recorded at link time for the locked profile.
 *
 * @param directory Prepared runtime or the installed runtime's internal directory.
 * @param prepared Directory containing the original link record.
 */
export async function checkGalleryRuntime(directory, prepared = "build/gallery/runtime")
{
	const lock = new URL("../poc/lean-link-spike/graph-lock.json", import.meta.url);
	const { runtime } = JSON.parse(await readFile(lock, "utf8"));
	const stamp = runtime.leanCommit + "-" + runtime.patchSetSha256 + "-browser.sha256";
	const expected = await readFile(join(prepared, stamp), "utf8").catch(error => {
		if(error.code !== "ENOENT") throw error;
		throw Error("Missing " + stamp + ". Run bash demos/prepare-runtime.sh first.", { cause: error });
	});
	let actual = "";
	for(const file of ["main.mjs", "main.wasm"])
		actual += createHash("sha256").update(await readFile(join(directory, file))).digest("hex") + "  " + file + "\n";
	if(actual !== expected) throw Error("Gallery runtime differs from " + stamp + " in " + directory);
}
