/**
 * The Lean Init sources a threaded SDK compiles, checked against the pinned commit. A Git
 * checkout answers through `git ls-tree`. The locked build's Lean source is the hash-fixed
 * archive of the same commit, which has no Git metadata; it names its commit in
 * .lean-wasm-source-commit, and the reviewed manifest config/lean-init-sources.v1.json then
 * stands in for the Git tree. That path checks the whole tree: a missing, extra, changed or
 * symlinked entry fails.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const manifestKind = "lean-bridge-lean-init-sources";
const blob = bytes => createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");

const listTree = async (root, prefix) => {
	const found = [];
	const walk = async relative => {
		for(const entry of await readdir(join(root, relative), { withFileTypes: true }))
		{
			const path = `${relative}/${entry.name}`;
			if(entry.isSymbolicLink()) throw new Error(`The Lean source's Init tree contains a symbolic link: ${path}`);
			if(entry.isDirectory()) await walk(path);
			else if(entry.isFile()) found.push(path);
			else throw new Error(`The Lean source's Init tree contains a special file: ${path}`);
		}
	};
	await walk(prefix);
	return found.sort();
};

/**
 * Check a Lean source archive's Init tree against the reviewed manifest and return the expected
 * blob of every file, keyed by path.
 *
 * @param root0 - Source and pins.
 * @param root0.source - Unpacked Lean source without Git metadata.
 * @param root0.commit - Full SHA of the Lean revision the build pins.
 * @param root0.manifest - The reviewed manifest document.
 */
export const verifyLeanInitArchive = async ({ source, commit, manifest }) => {
	if(manifest?.schemaVersion !== 1 || manifest.kind !== manifestKind || manifest.leanCommit !== commit || manifest.tree !== "stage0/stdlib/Init")
		throw new Error("The Init source manifest does not describe the pinned Lean commit");
	const marker = (await readFile(join(source, ".lean-wasm-source-commit"), "utf8")).trim();
	if(marker !== commit) throw new Error(`The Lean source archive is commit ${marker}, not the pinned ${commit}`);
	const expected = Object.keys(manifest.entries).sort();
	const found = await listTree(source, manifest.tree);
	const missing = expected.filter(path => !found.includes(path)), extra = found.filter(path => !Object.hasOwn(manifest.entries, path));
	if(missing.length || extra.length)
		throw new Error(`The Lean source's Init tree differs from the reviewed manifest: missing ${missing.length} (${missing.slice(0, 3).join(", ")}), extra ${extra.length} (${extra.slice(0, 3).join(", ")})`);
	const tree = new Map();
	for(const path of expected)
	{
		const item = manifest.entries[path], stat = await lstat(join(source, path));
		if(item.mode !== "100644" || !stat.isFile()) throw new Error(`Unexpected Init entry type: ${path}`);
		if(blob(await readFile(join(source, path))) !== item.sha1) throw new Error(`Changed Init source: ${path}`);
		tree.set(path, item.sha1);
	}
	return tree;
};

/**
 * The expected Init blobs for a Lean source: from Git when it is a checkout, otherwise from the
 * reviewed manifest after checking the whole archive tree.
 *
 * @param root0 - Source, pins and Git runner.
 * @param root0.source - Lean source directory.
 * @param root0.commit - Full SHA of the Lean revision the build pins.
 * @param root0.run - Runs git for a checkout; a promisified execFile.
 */
export const pinnedLeanInitTree = async ({ source, commit, run }) => {
	const git = await lstat(join(source, ".git")).then(() => true, () => false);
	if(!git)
	{
		const manifest = JSON.parse(await readFile(new URL("../../config/lean-init-sources.v1.json", import.meta.url), "utf8"));
		return verifyLeanInitArchive({ source, commit, manifest });
	}
	const { stdout } = await run("git", ["-C", source, "ls-tree", "-r", commit, "--", "stage0/stdlib/Init"], { maxBuffer: 4 << 20 });
	return new Map(stdout.trimEnd().split("\n").map(row => {
		const [meta, path] = row.split("\t");
		return [path, meta.split(" ")[2]];
	}));
};
