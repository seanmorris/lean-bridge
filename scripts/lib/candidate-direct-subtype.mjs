/** @file Authenticate the explicit Subtype constructor, immutable caller bytes and independently observed results. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const fixture="tests/fixtures/onboarding/structural-subtypes",native="tests/fixtures/structural-subtype-consumers/";
const authorFiles=["LICENSE","StructuralSubtypes.lean","lakefile.toml","lean-toolchain","package.json"];
export const subtypeHosts={
	dotnet: {target: "nuget",caller: "dotnet.cs",boundary: "Boundary.cs"}
	, ruby: {target: "rubygems",caller: "ruby.rb",boundary: "boundary.rb"}
	, rust: {target: "cargo",caller: "rust.rs",boundary: "boundary.rs"}
	, "php-native": {target: "php-native",caller: "php-native.php",boundary: "boundary.php"}};
export const subtypeTargets=Object.fromEntries(Object.entries({nuget: "StructuralSubtypes.Api",rubygems: "structuralsubtypes",cargo: "structuralsubtypes","php-native": "example/structuralsubtypes"}).map(([t,name])=>[t,{name,version: "1.0.0"}]));
export const subtypePins={
	sources: "6884929934cea47132521c0bc4b6c56dd257d2647d5891bfe8f389a5d194f478"
	, review: "5ad938bfe31c7a98ac28a2d2b9e5c8fcc855e0886618cbbf4fa9f288a0e78f74"
	, trees: {"ordinary-source": "9098d0671d80a8913f52131b9ec1c5f182c07c366fb9a47aedafa12284d46c92","reviewed-ir": "707fca263bd1aefed48cfa3b122f2b3a5dea318e7cd8d79e0315fcd4b15fe578"}};
export const directSite={parameters: [{kind: "subtype",constructor: "StructuralSubtypes.checkedPositive"}],result: {kind: "subtype",constructor: null}};
export const directOutput=((1n<<130n)+7n)+"\ncheckedPositive rejected zero\n1\n";
const counts={checks: 4119,rejections: 1042,snapshotControls: 6};
/**
 * Verify the Subtype declaration and its public representation.
 *
 * @param ir - Public binding IR for this author route.
 */
export function checkSubtypeDeclaration(ir)
{
	assert.equal(ir.declarations.length,12);const hits=ir.declarations.filter(x=>x.id==="lean:StructuralSubtypes.scalar");assert.equal(hits.length,1);
	const d=hits[0];assert.equal(d.source.declaration,"StructuralSubtypes.scalar");assert.equal(d.parameters.length,1);
	for(const s of [d.parameters[0],d.result])assert.deepEqual(s.type,{kind: "primitive",name: "nat"});
	assert.deepEqual(d.source.extensions["lean-lang.org/refinements"],directSite);
}
/**
 * Adapt the original caller to the selected author route.
 *
 * @param b - Original downstream caller source.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function adaptSubtypeCaller(b,route)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));const s=b.toString();
	assert.ok(s.includes("arg0") && s.includes("checkedPositive"));
	return Buffer.from(route==="ordinary-source"?s:s.replaceAll(/arg([01])/gu,"value$1"));
}
/**
 * Collect the host-specific Subtype callers and helper identities.
 *
 * @param cwd - Working directory of the source checkout.
 * @param hosts - Host profiles required by this release.
 * @param helpers - Helpers used to build or verify the application.
 * @param product - Immutable product revision under test.
 */
export async function subtypeInputs(cwd,hosts=subtypeHosts,helpers=["structural-subtype-rust-fixture","structural-subtype-ruby-fixture","structural-subtype-dotnet-fixture","structural-subtype-php-fixture","type-corpus-rust","fin-container-edge-dotnet-closure","fin-container-edge-ruby-closure","fin-container-edge-php-closure"],product=corpusCandidate)
{
	const git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n"),authorFiles.map(x=>fixture+"/"+x));
	const sources={},client={},bounds={};
	for(const p of [
		...authorFiles.map(s=>fixture+"/"+s)
		, ...Object.values(hosts).map(x=>native+x.caller)
		, ...["structural-subtype-installed-fixture","type-corpus-reviewed-ir","copied-fixture-install",...helpers].map(s=>"tests/helpers/"+s+".mjs")]){
		const b=git("show","HEAD:"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);
		}
	const {structuralSubtypeReview}=await load("tests/helpers/structural-subtype-installed-fixture.mjs");
	for(const [h,v] of Object.entries(hosts))
	{
		client[h]=await readFile(join(cwd,native+v.caller));
		bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-direct-subtype/"+v.boundary,import.meta.url));
		sources["verifier:"+v.boundary]=sha256(bounds[h]);
		for(const b of [client[h],bounds[h]])adaptSubtypeCaller(b,"reviewed-ir");
	}
	return {load,sources,client,bounds,review: structuralSubtypeReview()};
}
/**
 * Stage the source or reviewed Subtype project.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param settings - Target configuration for the selected suite.
 */
export async function configureSubtype(cwd,root,route,review,settings)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));const reviewed=route==="reviewed-ir";
	const {structuralSubtypeConfiguration}=await import(pathToFileURL(join(cwd,"tests/helpers/structural-subtype-installed-fixture.mjs")));
	const cfg={...structuralSubtypeConfiguration(reviewed?"reviewed":"ordinary",["c"]),targets: settings};
	await mkdir(root);for(const n of authorFiles)await copyFile(join(cwd,fixture,n),join(root,n));
	await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
	if(reviewed)await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return cfg;
}
/**
 * Decode the downstream Subtype result.
 *
 * @param s - Captured Subtype program output.
 */
export function parseSubtypeResult(s){const v=JSON.parse(s);assert.deepEqual(v,counts);return v;}
/**
 * Compare the paired Subtype executions.
 *
 * @param outputs - Results produced by the installed applications.
 */
export function checkSubtypePair(outputs)
{
	assert.equal(outputs.length,2);for(const pair of outputs)
	{assert.equal(pair.length,2);assert.equal(pair[0],pair[1]);}
	parseSubtypeResult(outputs[0][0]);assert.equal(outputs[1][0],directOutput);return counts.checks;
}
/**
 * Extract the selected host's Subtype observations.
 *
 * @param h - Downstream host under test.
 * @param client - Downstream application under test.
 */
export function subtypeObserved(h,client)
{
	assert.match(client.archive,/^[a-f0-9]{64}$/u);let outputs,callers;
	if(h==="ruby"||h==="rust")
	{
		assert.deepEqual(client.observations.map(x=>x.relocated),[false,true]);
		assert.ok(client.observations.every(x=>x.outputs.length===2));
		outputs=[0,1].map(i=>client.observations.map(x=>x.outputs[i]));callers=[client.source,client.bounds];
	}else
	{
		assert.ok(h==="dotnet"||h==="php-native");assert.deepEqual(client.observations.map(x=>x.id),["original","boundary"]);callers=client.observations.map(x=>x.source);
		outputs=client.observations.map(x=>{
			if(h==="dotnet")return [x.original,x.relocated];
			for(const r of [x.cold,x.relocated])
{assert.deepEqual(Object.keys(r).sort(),["strict","weak"]);assert.equal(r.weak,r.strict);}
			return [x.cold.weak,x.relocated.weak];
		});
	}
	for(const s of callers)assert.match(s,/^[a-f0-9]{64}$/u);assert.notEqual(...callers);
	return {archive: client.archive,callers,checks: checkSubtypePair(outputs),outputs};
}
