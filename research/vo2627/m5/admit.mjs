/**
 * Opt into dictionary copies only after verifying a separately supplied
 * release. A copy-only M4 receipt grants no dictionary operation.
 *
 * @file
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, digest } from "../m3/common.mjs";
import * as copies from "../m4/admit.mjs";
import { authorize, project } from "./projection.mjs";
import { reviewed } from "./review.mjs";

const policy = (trusted, route) => {
	const { contract, identity } = trusted.bundle;
	assert.equal(digest(canonical(contract)), identity);
	const d = contract.dictionary;
	assert.equal(d?.version, 1, "dictionary version");
	assert.equal(d.capability, "dictionary-copy");
	assert.equal(d.review, route === "reviewed" ? digest(canonical(reviewed)) : null);
	return d;
};

/**
 * Reject stale or incompatible packages before extraction.
 *
 * @param trusted - Approved external release.
 * @param path - Local tarball file.
 * @param profile - Consumer profile.
 * @param route - Expected authoring mode.
 */
export function admitArchive(trusted, path, profile, route)
{
	policy(trusted, route);
	copies.admitArchive(trusted, path, profile, route);
}

/**
 * Rebuild the descriptor from authenticated facts and v5 paths before use.
 *
 * @param trusted - Approved external release.
 * @param dir - Installed directory.
 * @param profile - Consumer profile.
 * @param route - Expected authoring mode.
 */
export function admitInstalled(trusted, dir, profile, route)
{
	const d = policy(trusted, route);
	copies.admitInstalled(trusted, dir, profile, route);
	const metadata = file => readFileSync(join(dir, "metadata", file));
	const facts = metadata("facts.json"), bytes = metadata("dictionary.json");
	assert.equal(digest(facts), d.facts);
	assert.equal(digest(bytes), d.projection);
	const expected = project(JSON.parse(metadata("api.binding-ir.v5.json")), JSON.parse(facts));
	authorize(expected, bytes);
	if(route === "reviewed") authorize(expected, metadata("dictionary-review.json"));
	const layout = JSON.parse(metadata("layout.json"));
	const table = JSON.parse(metadata("table.json"));
	for(const site of expected.sites)
	{
		const id = "lean:" + site.binding;
		const root = layout.graph.roots.find(r => r.bindingId === id);
		const base = layout.graph.roots.find(r => r.bindingId === (site.field ? "lean:Probe.Nested.nested" : "lean:Probe.entries"));
		assert.deepEqual(root.parameters, base.parameters);
		assert.equal(root.result, base.result);
		assert.equal(table.roots[id].op, layout.graph.roots.indexOf(root));
	}
	return d.signature;
}
