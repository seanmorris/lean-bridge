/**
 * Reconcile the test-only growth component with the M4 authority and
 * recheck all staged bytes before the installed consumers run.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { digest } from "../../m3/common.mjs";

const dir = process.argv[2];
const read = name => readFileSync(new URL(name, import.meta.url));
const seen = new Set();
for(const route of ["ordinary", "reviewed"])
{
	const pin = JSON.parse(read("../../m4/evidence/" + route + "/release.json"));
	const r = JSON.parse(read("evidence/" + route + ".json"));
	assert.equal(r.route, route);
	assert.equal(r.base, pin.bundle.identity);
	assert.notEqual(r.component, r.base);
	assert.notEqual(r.inventory["internal/runner"], pin.bundle.runtime.node);
	seen.add(r.component);
	for(const file of ["consumer.c", "consumer.mjs"]) assert.equal(r.inventory[file], digest(read(file)));
	if(dir)
	{
		const root = join(dir, "test-" + route);
		const paths = readdirSync(root, { recursive: true, withFileTypes: true });
		assert.equal(paths.filter(e => e.isFile()).length, Object.keys(r.inventory).length);
		for(const [file, sha] of Object.entries(r.inventory))
			assert.equal(digest(readFileSync(join(root, file))), sha, file);
	}
}
assert.equal(seen.size, 2);
const [c, js] = read("evidence/results.jsonl").toString().trim().split("\n").map(s => JSON.parse(s));
assert.deepEqual(c, { host: "c", checks: 53, rejected: 6, live: 0 });
assert.deepEqual(js, { host: "js", rejected: 5, tree: 63, outline: 42, nested: 31, width: 131070, bytes: 16777064 });
