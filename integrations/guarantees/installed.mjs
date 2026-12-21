/** @file Read-only snapshot of the pilot's flat npm install. Never import package code. */
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * Hash a file or ordered tree index.
 *
 * @param bytes Exact file bytes or UTF-8 text.
 */
export const digest = bytes => createHash("sha256").update(bytes).digest("hex");
export const component = "@lean-gallery/discount";
export const packages = [component, "@lean-bridge/runtime"];

/**
 * Take one snapshot for both integrity checks and declaration generation.
 *
 * @param modules Consumer node_modules.
 * @param name Fixed package coordinate.
 */
export function snapshot(modules, name)
{
	if(!packages.includes(name)) throw Error("Unknown package");
	const files = new Map();
	let bytes = 0;
	const visit = (directory, prefix) => {
		if(!lstatSync(directory).isDirectory()) throw Error("Expected a real directory");
		for(const entry of readdirSync(directory).sort())
		{
			const path = join(directory, entry);
			const stat = lstatSync(path);
			if(stat.isDirectory()) visit(path, prefix + entry + "/");
			else
			{
				bytes += stat.size;
				if(!stat.isFile() || bytes > 32 * 1024 * 1024) throw Error("Unexpected installation entry");
				files.set(prefix + entry, readFileSync(path));
			}
		}
	};
	const [scope, leaf] = name.split("/");
	if(!lstatSync(join(modules, scope)).isDirectory()) throw Error("Unexpected scope");
	visit(join(modules, scope, leaf), "");
	const tree = digest(JSON.stringify([...files].map(([path, data]) => [path, digest(data)])));
	return { files, tree };
}
