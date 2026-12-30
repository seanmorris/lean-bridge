/**
 * Independently pinned local installer. The selected code may run only
 * after the whole inventory and the host-specific offer agree.
 *
 * @file
 */
import assert from "node:assert/strict";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../../m3/common.mjs";
import { describe, negotiate } from "../contract.mjs";

const read = path => readFileSync(join(import.meta.dirname, path));
const json = path => JSON.parse(read(path));

/**
 * Rebuild an expected selection from independently measured v5 and M5 facts.
 *
 * @param route - Approved authoring route.
 */
export function policy(route)
{
	assert.ok(["ordinary", "reviewed"].includes(route));
	const base = json("../../m5/evidence/" + route + "/release.json");
	const release = json("evidence/" + route + "/release.json");
	const graph = json("../../m3/evidence/api.binding-ir.v5.json");
	const selection = json("../../m5/evidence/dictionary.json");
	const expected = describe(base, graph, selection);
	assert.equal(expected.route, route);
	assert.equal(release.version, 1);
	const index = Number(route === "reviewed");
	assert.equal(digest(canonical(expected)), json("../evidence/protocol.json").identities[index]);
	return { base, release, expected };
}

/**
 * Only accept a byte-identical archive for its prescribed consumer.
 *
 * @param release - Trusted companion identities outside the package.
 * @param name - Archive role.
 * @param path - Local archive before extraction.
 */
export function admitArchive(release, name, path)
{
	assert.ok(["runtime", "node", "c"].includes(name));
	assert.equal(digest(readFileSync(path)), release.archives[name].sha256, "archive");
}

const inventory = (root, trusted) => {
	const actual = Object.create(null);
	const walk = dir => {
		const path = join(root, dir);
		assert.ok(lstatSync(path).isDirectory(), "directory");
		for(const name of readdirSync(path))
		{
			const key = join(dir, name), item = join(root, key), info = lstatSync(item);
			if(info.isDirectory()) walk(key);
			else
			{
				assert.ok(info.isFile() && info.nlink === 1, "regular file");
				actual[key] = digest(readFileSync(item));
			}
		}
	};
	walk("");
	assert.equal(canonical(actual), canonical(trusted), "inventory");
};

/**
 * Read and check every installed byte before compiling or importing it.
 *
 * @param approval - Separate route policy.
 * @param paths - Relocated roots by role.
 */
export function admitInstalled(approval, paths)
{
	const { expected, release } = approval;
	for(const key of ["runtime", "node", "c"]) inventory(paths[key], release.archives[key].inventory);
	const runtime = readFileSync(join(paths.runtime, "runtime.mjs"));
	for(const host of ["node", "c"])
	{
		const get = name => readFileSync(join(paths[host], name));
		const receipt = get("receipt.json").toString();
		const request = get("request.json").toString(), model = get("component.json");
		assert.equal(digest(model), release.id, "component identity");
		const { methods, version, request: identity } = JSON.parse(model);
		assert.equal(version, 1);
		assert.equal(identity, digest(request), "request identity");
		const dispatch = methods.map(({ identity: site, operations }) => ({ identity: site, operations }));
		assert.deepEqual(dispatch, JSON.parse(receipt).dispatch);
		assert.deepEqual(methods.map(m => m.tag), [1, 2, 3, 4, 5, 6, 7]);
		const c = host === "c";
		const measured = {
			receipt, runtime: c ? get("include/views.h") : runtime
			, component: get(c ? "lib/views.o" : "session")
		};
		assert.deepEqual(negotiate(expected, request, release.approvals[host], measured), expected);
		if(c) assert.ok(measured.runtime.includes('#define VO_COMPONENT "' + release.id + '"'));
		else assert.ok(get("index.mjs").includes(release.id));
	}
}
