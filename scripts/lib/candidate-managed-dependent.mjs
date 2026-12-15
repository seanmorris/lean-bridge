/** @file Independent value-dependent Fin contract and the actual managed package consumers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const repairedManagedDependentSources="d9e057dacd4aafae7aca6621f30237618108abc591b7eba97538d5a879c35877";

export const dependentManagedHosts={java: {target: "maven",ext: "java",checks: 2037},kotlin: {target: "maven",ext: "kt",checks: 2036},dotnet: {target: "nuget",ext: "cs",checks: 2036}};
export const dependentManagedSettings={maven: {name: "org.leanbridge:dependentfin",version: "1.0.0"},nuget: {name: "DependentFin.Api",version: "1.0.0"}};
export const livePins={sources: "f90ae693833b55899b96c9662dadf85920656dab0b92fe71d96b96bc9f147b7f"
	, review: "f10fde74fd67949f090d6d05b4fd0d0e649d8f49912668f07cf76c0cdb7efba4"
	, trees: {"ordinary-source": "ef9773caee4cdc717873e90c5df88245b1275c2a7649ac5b35aef3681cfe62c7","reviewed-ir": "efa9c6f74d64832c833e045677507e16341beca857baa9ad72b88f4d2d071250"}};
const parameter=i=>({kind: "fin-parameter",parameter: i}),f="tests/fixtures/onboarding/native-dependent-fin",files=["DependentFin.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"];
export const liveRefinements={"DependentFin.mirror": {parameters: [null,parameter(0)],result: null},"DependentFin.label": {parameters: [null,null,parameter(1),null],result: null}};
/**
 * Check the live bound exposed by the dependent Fin API.
 *
 * @param ir - Public binding IR for this author route.
 */
export function checkLiveBindings(ir)
{
	assert.deepEqual(ir.declarations.map(d=>d.source.declaration).sort(),Object.keys(liveRefinements).sort());
	for(const d of ir.declarations)
	{
		const n=d.source.declaration,mirror=n==="DependentFin.mirror",types=mirror?["nat","nat"]:["nat","nat","nat","string"];
		assert.deepEqual(d.parameters.map(p=>p.type),types.map(name=>({kind: "primitive",name})));
		assert.deepEqual(d.result.type,{kind: "primitive",name: mirror?"nat":"string"});
		assert.deepEqual(d.source.extensions["lean-lang.org/refinements"],liveRefinements[n]);
	}
}
export const boundaryOutput="0\narg2 is not below its dependent Fin bound arg1\nedge:"+String(2n**131n)+"\n";
/**
 * Verify the installed client's dependent Fin results.
 *
 * @param host - Downstream language or runtime profile.
 * @param outputs - Results produced by the installed applications.
 */
export function liveOutputs(host,outputs)
{
	const n=dependentManagedHosts[host].checks,s="dependent-fin-ok:"+n+"\n";
	assert.deepEqual(outputs,[[s,s],[boundaryOutput,boundaryOutput]]);return n;
}
/**
 * Collect the original dependent Fin applications and producer inputs.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function dependentManagedInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	assert.deepEqual(git("ls-tree","-r","--name-only",product,"--",f).toString().trim().split("\n"),files.map(n=>f+"/"+n));
	const sources={},client={},bounds={};
	const get=async p=>{const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	for(const p of [
		...files.map(n=>f+"/"+n)
		, "tests/managed-dependent-fin.test.mjs"
		, "tests/helpers/managed-dependent-fin.mjs"
		, "tests/helpers/type-corpus-reviewed-ir.mjs"
		, "tests/fixtures/type-corpus/cases.mjs"

		, "tests/helpers/fin-container-edge-jvm-closure.mjs"
		, "tests/helpers/fin-container-edge-dotnet-closure.mjs"
		, "tests/helpers/jvm-maven-installed.mjs"
		, "tests/fixtures/jvm-sync-io/settings.xml"
		, "tests/fixtures/jvm-sync-io/prerequisites.xml"])await get(p);
	for(const [h,{ext}] of Object.entries(dependentManagedHosts))
	{
		client[h]=await get("tests/fixtures/dependent-fin-consumers/"+h+"."+ext);
		bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-managed-dependent/bounds."+ext,import.meta.url));sources["verifier:bounds."+ext]=sha256(bounds[h]);
	}
	const spec=await load("tests/helpers/managed-dependent-fin.mjs"),review=spec.dependentFinReviewedIr();assert.deepEqual(spec.dependentFinRefinements,liveRefinements);checkLiveBindings(review);
	assert.deepEqual(Object.fromEntries(Object.keys(dependentManagedHosts).map(h=>spec.dependentFinTargets[h])),dependentManagedSettings);
	return {sources,client,bounds,load,review};
}
/**
 * Stage the dependent binding for the requested managed targets.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param targets - Package targets selected for this project.
 */
export async function configureLive(cwd,root,route,review,targets)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));await mkdir(root);
	for(const name of files)await writeFile(join(root,name),await readFile(join(cwd,f,name)),{flag: "wx"});
	const config={schemaVersion: 1,modules: ["DependentFin"],targets};await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
	if(route==="reviewed-ir")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return config;
}
