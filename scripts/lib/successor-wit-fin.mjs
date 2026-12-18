/** @file Verify both fixed Fin Wasmtime applications, their checked bounds, and the SDK that actually serviced each call. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {reviewedScalarHostIr} from "../../tests/helpers/reviewed-scalar-host-fixture.mjs";
import {checkDirectFinDeclarations,directFinContract} from "./candidate-direct-fin.mjs";
import {portableFinOutput} from "./candidate-direct-fin-portable.mjs";
import {originalWitFinProgram,witFinOriginal,witFinBoundary,witFinReview,witFinSettings,witFinTrees} from "./candidate-wit-direct-fin.mjs";
import {inspectWitValuePackage} from "./successor-wit-specializations.mjs";

export const finStem="nativefin-1.0.0-wit-wasi",finConfig={schemaVersion: 1,modules: ["NativeFin"],targets: witFinSettings};
const hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[a-f0-9]{64}$/u);
const callers={original: witFinOriginal,boundary: witFinBoundary};
const outcomes={original: {hostVersion: "42.0.1",checks: 2027,rejections: 1013,results: []},boundary: {hostVersion: "42.0.1",checks: 14,rejections: 0,results: [portableFinOutput]}};
/** Independent reviewed model shared with the historical Fin corpus. */
export function finReview()
{
	const ir=reviewedScalarHostIr("nativefin");checkDirectFinDeclarations(ir);assert.equal(hash(ir),witFinReview);return ir;
}
/**
 * Read both authentic programs before running; the old inline caller is parsed, not evaluated.
 *
 * @param read - Immutable product Git reader.
 */
export async function finPrograms(read)
{
	const original=originalWitFinProgram(read("tests/wit-fin.test.mjs").toString()),boundary=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds-wit.c",import.meta.url));
	assert.equal(sha256(boundary),witFinBoundary);return {original,boundary};
}
/**
 * Authenticate the release model, the fixed refinements, and the embedded package.
 *
 * @param dir - One pass of a clean build.
 * @param route - Ordinary or reviewed.
 * @param blobs - Retained compressed release.
 */
export function inspectWitFin(dir,route,blobs=join(dir,"handoff"))
{
	const expected=finReview(),contract=ir=>{checkDirectFinDeclarations(ir);assert.equal(reviewedContractDifference(expected,ir),null);return directFinContract;};
	const checkModel=m=>assert.deepEqual(Object.fromEntries(m.exports.map(e=>[e.name,e.refinements])),directFinContract);
	return inspectWitValuePackage(dir,route,blobs,{expected,tree: witFinTrees[route],config: finConfig,module: "NativeFin",lean: "7399d8119ceced0dca35994130e85636025cb2340d7265dff9dd9062e4e17c3b",name: "nativefin",contract,checkModel});
}
/**
 * Check both the values and all mapped library identities for each linked application.
 *
 * @param trial - Retained executions.
 * @param providers - Library digests from the SDK tarball.
 */
export function checkFinWitTrial(trial,providers)
{
	const libs=Object.keys(providers).sort(),components=libs.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));assert.equal(components.length,1);
	assert.deepEqual(libs,[...components,"libnativefin.so","libnativefin_wasmtime.so","libwasmtime.so","liblean_bridge_native.so","libleanshared.so"].sort());Object.values(providers).forEach(hex);
	hex(trial.author);hex(trial.consumer);assert.deepEqual(Object.keys(trial.clients).sort(),["boundary","original"]);
	for(const [id,c] of Object.entries(trial.clients))
	{
		assert.equal(c.source,callers[id]);hex(c.binary);assert.deepEqual(Object.keys(c.stages).sort(),["installed","moved","reoccupied"]);
		for(const [k,seen] of Object.entries(c.stages))
		{
			const prefix=k==="installed"?"installed":"moved";
			assert.deepEqual(seen,{binary: c.binary,value: outcomes[id],providers: Object.fromEntries(libs.map(n=>[n,{file: prefix+"/lib/"+n,sha256: providers[n]}]))});
		}
	}
	assert.notEqual(trial.clients.original.binary,trial.clients.boundary.binary);
}
/**
 * Admit only fixed Fin direct parameters and results, never callback sites or dependent bounds.
 *
 * @param rows - Both cold builds of each author selection.
 */
export function finWitPositions(rows)
{
	assert.deepEqual(rows.map(r=>r.route),Object.keys(witFinTrees));const roots=[];
	for(const r of rows)
	{
		assert.equal(r.tree,witFinTrees[r.route]);assert.equal(r.contract,hash(directFinContract));assert.equal(r.archive.path,"archives/"+finStem+".tar.gz");assert.ok(Number.isSafeInteger(r.archive.bytes)&&r.archive.bytes>0);
		for(const h of [r.model,r.binding,r.archive.sha256,r.receipt,r.runtime,r.component,r.manifest])hex(h);
		assert.equal(r.trials.length,2);for(const t of r.trials)
		{checkFinWitTrial(t,r.providers);roots.push(t.author,t.consumer);}
	}
	assert.equal(new Set(roots).size,8);assert.notEqual(rows[0].receipt,rows[1].receipt);assert.notEqual(rows[0].archive.sha256,rows[1].archive.sha256);
	return rows.flatMap(r=>["parameter","result"].map(p=>["wit-wasi","fin",r.route,p].join("/"))).sort();
}
