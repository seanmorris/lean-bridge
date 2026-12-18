/** @file Recreate the immutable scripting HostNull author and independent reviewed source. */
import assert from "node:assert/strict";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {basename,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";

export const scriptingRoutes=["ordinary","reviewed"],scriptingPositions=["parameter","result","field","callback-parameter","callback-result"];
export const scriptingExtensions={perl: "pl",python: "py",ruby: "rb"};
export const scriptingTargets={cpan: {module: "LeanBridge::HostNullDemo",version: "1.000"},pypi: {name: "host-null-demo-api",version: "1.0.0"},rubygems: {name: "host-null-demo-api",version: "1.0.0"}};
const fixture="tests/fixtures/onboarding/host-null/",names=["HostNullDemo.lean","lakefile.toml","lean-toolchain","package.json"];
/**
 * Derive inputs and author configuration from the candidate fixture, not from a package under test.
 *
 * @param cwd - Clean candidate checkout.
 * @param blob - Read a source blob from the immutable revision.
 */
export async function scriptingNullAuthor(cwd,blob)
{
	const load=p=>import(pathToFileURL(join(cwd,p)).href);
	const {hostNullReviewedIr,hostNullProjection,hostNullArities}=await load("tests/helpers/host-null-fixture.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{createComponentPrivateAbi}=await load("src/build/component-callable-adapters.mjs");
	const review=hostNullReviewedIr(),reviewSha=sha256(canonicalJson(review));assert.equal(reviewSha,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");
	assert.deepEqual(installedNullPositions(review),scriptingPositions);const inputs={},callers={};
	const remember=async p=>{const b=blob(p);assert.deepEqual(await readFile(join(cwd,p)),b);inputs[p]=sha256(b);return b;};
	for(const p of ["tests/helpers/host-null-fixture.mjs","tests/helpers/host-null-scripting-installed.mjs","tests/helpers/checked-record-perl-install.mjs","tests/helpers/fin-container-edge-python-closure.mjs","tests/helpers/fin-container-edge-ruby-closure.mjs","scripts/check-host-null-scripting-ci.mjs"]) await remember(p);
	for(const [p,ext] of Object.entries(scriptingExtensions)) callers[p]=await remember("tests/fixtures/host-null-consumers/"+p+"."+ext);
	const projectFiles={};for(const n of names) projectFiles[n]=await remember(fixture+n);
	const configure=async(dir,route,targets=scriptingTargets)=>{
		assert.ok(scriptingRoutes.includes(route));await mkdir(dir);
		const cfg={schemaVersion: 1,modules: ["HostNullDemo"],hostProjections: [hostNullProjection],targets};
		if(route==="ordinary") Object.assign(cfg,{exports: review.declarations.map(d=>d.source.declaration),arities: hostNullArities});
		for(const [n,b] of Object.entries(projectFiles)) await writeFile(join(dir,basename(n)),b,{flag: "wx"});
		await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(route==="reviewed") await writeFile(join(dir,"reviewed.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		const {sourceTreeSha256: tree}=await inspectLeanProject(dir);return {tree,cfg};
	};
	const semantic=ir=>{const abi=createComponentPrivateAbi(ir),by=k=>(a,b)=>a[k].localeCompare(b[k]);return sha256(canonicalJson({...abi,types: abi.types.toSorted(by("id")),callbacks: abi.callbacks.toSorted(by("id")),exports: abi.exports.toSorted(by("bindingId"))}));};
	return {load,inputs,review,reviewSha,callers,semantic,configure};
}
