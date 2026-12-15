/** @file Rebuild the public Recursive.Envelope source independently of the three downstream consumers. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../../src/capsule/node.mjs";
import {inspectFieldPositions} from "./candidate-npm-field-positions.mjs";

/**
 * Identify the recursive member positions exposed by the public binding.
 *
 * @param ir - Public binding IR for this author route.
 */
export function recursiveFieldSites(ir)
{
	const [site]=inspectFieldPositions("recursive",ir);
	return [{shape: site.shape,member: site.field,position: "field",record: site.record,declaration: "lean:Recursive."+site.method}];
}
/**
 * Prepare a recursive project from the frozen author inputs.
 *
 * @param load - Load a helper from the immutable product checkout.
 * @param frozen - Original project inputs from the candidate revision.
 * @param targets - Package targets selected for this project.
 */
export async function recursiveFieldAuthor(load,frozen,targets)
{
	const base="tests/fixtures/onboarding/npm-recursive/",files={};
	for(const name of ["Recursive.lean","lean-toolchain","lakefile.toml","LICENSE"])files[name]=await frozen(base+name);
	const helper="tests/helpers/recursive-fixture.mjs";await frozen(helper);
	const {recursiveReviewedIr}=await load(helper),review=recursiveReviewedIr();
	const modules=["Recursive"],exports=review.declarations.map(d=>d.source.declaration),sites=recursiveFieldSites(review);
	for(const [host,name] of [["python","recursive-installed.py"],["ruby","recursive-ruby-installed.rb"],["rust","recursive-installed.rs"]])
	{
		const b=await frozen("tests/fixtures/structured-types/"+name);
		assert.ok(b.includes({python: "lb.envelope(envelope) == envelope",ruby: "M.envelope(value) == value",rust: "api::envelope(&envelope)? == envelope"}[host]));
	}
	const configure=async(root,route)=>{
		assert.ok(["ordinary-source","reviewed-ir"].includes(route));await mkdir(root);const reviewed=route==="reviewed-ir";
		for(const [f,b] of Object.entries(files))await writeFile(join(root,f),b,{flag: "wx"});
		const cfg={schemaVersion: 1,modules,targets,...reviewed?{}:{exports}};
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(reviewed)await writeFile(join(root,"reviewed.binding-ir.json"),canonicalJson(review),{flag: "wx"});return cfg;
	};
	return {modules,exports,sites,review,configure};
}
