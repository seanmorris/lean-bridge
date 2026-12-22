/** @file Attach the verified Java and Kotlin sources to an ordinary Maven coordinate. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sha256 } from "../capsule/node.mjs";
import { createDeterministicZip } from "./deterministic-zip.mjs";

/**
 * Maven looks up a sources classifier next to the binary. Keep the two-file
 * offline handoff: it already embeds every source, and now authenticates the
 * exact companion ZIP as well. Never scan the working tree for source files.
 *
 * @param root - Maven package staging root.
 * @param coordinate - Generated repository directory for one package version.
 * @param base - Artifact ID and version.
 * @param sources - Regenerated sources checked against the compiler inputs.
 */
export async function attachMavenSources(root, coordinate, base, sources)
{
	const directory = join(root, "sources");
	await mkdir(directory);
	for(const [path, contents] of Object.entries(sources))
	{
		const match = /^src\/main\/(?:java|kotlin)\/((?:[A-Za-z0-9_$]+\/)+[A-Za-z0-9_$]+\.(?:java|kt))$/u.exec(path);
		if(!match)
		{
			if(path.endsWith(".java") || path.endsWith(".kt")) throw new Error("Invalid generated source path: " + path);
			continue;
		}
		const file = join(directory, match[1]);
		await mkdir(dirname(file), { recursive: true });
		await writeFile(file, contents, { flag: "wx" });
	}
	const bytes = await createDeterministicZip({ directory, sourceDateEpoch: 315532800 });
	const file = join(coordinate, base + "-sources.jar");
	const digest = sha256(bytes) + "\n";
	await mkdir(coordinate, { recursive: true });
	await writeFile(file, bytes, { flag: "wx" });
	await writeFile(file + ".sha256", digest, { flag: "wx" });
	return digest;
}
