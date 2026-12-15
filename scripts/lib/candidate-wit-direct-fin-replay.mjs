/** @file Authenticate the WIT component, its C companion and the original relocated Wasmtime callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {compileCopiedWitModel} from "../../src/backends/wit/copied-model.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {validateWitInstallation} from "../../tests/helpers/type-corpus-wit-evidence.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {assertTrialNames,readTrialJson} from "./candidate-trial-handoff.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {directFinPackage} from "./candidate-direct-fin-package.mjs";
import {replayDirectFinHostRoute} from "./candidate-direct-fin-host-replay.mjs";
import {checkWitFinExports,originalWitFinProgram,witDirectFinObserved,witFinBoundary,witFinOriginal,witFinReview,witFinSettings,witFinSources,witFinTrees} from "./candidate-wit-direct-fin.mjs";

const host="wit-wasi",hash=v=>sha256(canonicalJson(v)),id=b=>({bytes: b.length,sha256: sha256(b)}),hex=h=>assert.match(h,/^[a-f0-9]{64}$/u);
export const witDirectVerifier="0f0dbaa08099d37eedfd67dc75c24a94a2b2676b";
export const witDirectSpec={
	groups: directFinRoutes
	, verifier: witDirectVerifier
	, workflow: "candidate-wit-direct-fin.yml"
	, tag: "ci/vo1224-wit-direct-fin/"
	, title: "Install both direct Fin component packages and exercise their Wasmtime hosts"
	, start: "clean WIT build and installed Fin callers"
	, finish: "Verified WIT Fin routes: "
	, steps: [
		"Check out the verifier"
		, "Check out the immutable candidate"
		, "Check immutable WIT inputs and install pinned Lean and wasm-tools"
		, "Build the pinned Wasmtime C API"
		, "Run both clean builds and original and relocated Wasmtime clients"
		, ...directFinRoutes.map(r=>"Retain "+r+" WIT packages and both original installations")]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["wit-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
/**
 * Read the original WIT Fin callers.
 *
 * @param blob - Read a pinned file from the producer revision.
 */
function callers(blob)
{
	return {original: originalWitFinProgram(blob(corpusCandidate,"tests/wit-fin.test.mjs").toString()),boundary: blob(witDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds-wit.c")};
}
/**
 * Resolve the WIT Fin inputs from the producer checkout.
 *
 * @param group - Package group under review.
 * @param blob - Read a pinned file from the producer revision.
 */
function inputs(group,blob)
{
	const src=callers(blob);assert.deepEqual([sha256(src.original),sha256(src.boundary)],[witFinOriginal,witFinBoundary]);
	assert.match(group.tools.wasmVersion,/^wasm-tools 1\.245\.1\b/u);hex(group.tools.wasm);hex(group.tools.wasmtime);
}
/**
 * Relative names and hashes must agree for every common ELF; neither host may silently load a peer library.
 *
 * @param c - Recorded application or producer evidence.
 * @param wit - WIT runtime and library observations.
 */
export function compareWitFinLibraries(c,wit)
{
	const components=Object.keys(c).filter(s=>/^lib\/libcomponent_[a-f0-9]+\.so$/u.test(s));assert.equal(components.length,1);
	const common=[...components,"lib/libnativefin.so","lib/liblean_bridge_native.so","lib/libleanshared.so"];
	assert.deepEqual(Object.keys(c).sort(),[...common,"lib/libnativefin_gmp.so","lib/libgmp.so.10"].sort());
	assert.deepEqual(Object.keys(wit).sort(),[...common,"lib/libnativefin_wasmtime.so","lib/libwasmtime.so"].sort());
	for(const s of common)assert.deepEqual(wit[s],c[s],s);
}
/**
 * Parse the generated WIT package with the selected tools.
 *
 * @param files - Files supplied to the downstream application.
 * @param tools - Tools used to compile or run the client.
 */
async function parseWit(files,tools)
{
	const bin=process.env.LEAN_BRIDGE_WASM_TOOLS??resolve(".toolchains/wasm-tools/bin/wasm-tools");assert.equal(sha256(await readFile(bin)),tools.wasm);
	const call=(...args)=>execFileSync(bin,args,{encoding: "utf8",timeout: 20000});assert.equal(call("--version").trim(),tools.wasmVersion);
	const dir=await mkdtemp(join(tmpdir(),"lb-wit-fin-declarations-")),out={};
	try
	{
		for(const [key,path] of [["wit","wit/nativefin.wit"],["component","component/nativefin.wasm"]])
		{
			const data=files.get(path),f=join(dir,basename(path));await writeFile(f,data,{flag: "wx"});
			if(key==="component")call("validate","--features","component-model",f);
			const document=JSON.parse(call("component","wit",f,"--json"));out[key]={document,signatures: checkWitFinExports(document),inputSha256: sha256(data)};
		}
	}finally
	{await rm(dir,{recursive: true});}return out;
}
/**
 * Inspect the WIT Fin package handoff.
 *
 * @param options - WIT package receipt and original author inputs.
 * @param options.receipt - Authenticated package receipt.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.blob - Read a pinned file from the producer revision.
 * @param options.group - Package group under review.
 */
async function open({receipt,modelBytes,handoff,blob,group})
{
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["c",host]);const [c,p]=["c",host].map(k=>receipt.packages.find(x=>x.target===k));
	for(const x of [c,p])assert.deepEqual([x.name,x.version,x.role,x.profile,x.runtimeDelivery,x.ecosystem,x.requires,x.artifacts.length],["nativefin","1.0.0","component","native-library-v1","embedded",x.target,[],1]);
	const cp=directFinPackage("c",await readFile(join(handoff,c.artifacts[0].path)),c,modelBytes,"nativefin");
	const [a]=p.artifacts,bytes=await readFile(join(handoff,a.path)),root="nativefin-1.0.0-wit-wasi";assert.equal(a.path,"archives/"+root+".tar.gz");assert.deepEqual(id(bytes),{bytes: a.bytes,sha256: a.sha256});
	const files=openTar(bytes,root),m=JSON.parse(files.get("lean-bridge-package.json")),model=JSON.parse(modelBytes);
	assert.equal(files.get("lean-bridge-package.json").toString(),canonicalJson(m));assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
	for(const [k,f] of Object.entries(m.files))assert.deepEqual(id(files.get(k)),f,k);
	assert.deepEqual([m.component,m.sourceIdentity,m.bindingIrSha256,m.runtimeIdentity,p.runtimeIdentity,m.glibcMinimumVersion],[model.component,model.sourceIdentity,model.bindingIrSha256,cp.runtime,cp.runtime,"2.38"]);
	assert.deepEqual(files.get("share/lean-bridge/component/model.json"),modelBytes);assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),model.bindingIr);
	const proj=compileCopiedWitModel(model.bindingIr,witFinSettings[host],{callables: true});
	for(const [k,want] of [["wit/nativefin.wit",proj.wit],["component/nativefin.wat",proj.wat],["binding-manifest.json",canonicalJson(proj.manifest)]])assert.equal(files.get(k).toString(),want);
	const libraries=Object.fromEntries(Object.entries(m.files).filter(([k])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(k)));compareWitFinLibraries(cp.libraries,libraries);
	assert.equal(libraries["lib/libwasmtime.so"].sha256,group.tools.wasmtime);
	for(const k of Object.keys(libraries))assert.deepEqual(files.get(k).subarray(0,6),Buffer.from([127,69,76,70,2,1]));
	const declarations=await parseWit(files,group.tools),wit={archive: a.sha256,manifest: hash(m),fileSet: hash(m.files),component: m.componentSha256,api: hash(declarations),runtime: cp.runtime,libraries};
	return {packages: {c: cp,wit},replayContext: {manifest: m,declarations,source: callers(blob),tools: group.tools}};
}
/**
 * Prove that each packaged ELF was opened from this execution's expected root, exactly once.
 *
 * @param observation - Libraries observed by the deployed application.
 * @param dir - Working directory for the selected host.
 * @param libraries - Native libraries required by the package.
 * @param other - Libraries from the other deployment to exclude.
 */
export function witFinLoaded(observation,dir,libraries,other)
{
	const {loadedLibraries,...output}=observation;assert.equal(new Set(loadedLibraries).size,loadedLibraries.length);
	assert.deepEqual(loadedLibraries.filter(p=>p.startsWith(dir+"/")).sort(),Object.keys(libraries).map(k=>join(dir,k)).sort());
	assert.ok(!loadedLibraries.some(p=>p.startsWith(other+"/")));
	for(const k of Object.keys(libraries))assert.equal(loadedLibraries.filter(p=>basename(p)===basename(k)).length,1,k);
	return output;
}
/**
 * Check the Fin trial and installed WIT packages.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param packages - Packages supplied to the installed application.
 */
export function witDirectFinTrial(t,route,pass,release,packages)
{
	assert.deepEqual([t.route,t.pass,t.release,Object.keys(t.clients)],[route,pass,release,[host]]);
	const client=t.clients[host];assert.equal(client.archive,packages.wit.archive);const observed=witDirectFinObserved(host,client);
	assert.notEqual(client.rows[0].record,client.rows[1].record);
	return {original: hash(t),semantic: hash({release,observations: {[host]: observed}})};
}
/**
 * Compare the WIT trial observations against the installed release.
 *
 * @param t - Recorded trial or its toolchain metadata.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Release identity from the producer.
 * @param options - Verified WIT packages for this trial.
 * @param options.packages - Packages supplied to the installed application.
 * @param dir - Working directory for the selected host.
 * @param ctx - Verification context for this author route.
 */
async function trial(t,route,pass,release,{packages},dir,ctx)
{
	const normalized=witDirectFinTrial(t,route,pass,release,packages),records=join(dir,"records");await assertTrialNames(records,["original.json","boundary.json"]);
	for(const row of t.clients[host].rows)
	{
		const r=await readTrialJson(join(records,row.id+".json"));assert.equal(hash(r),row.record);
		const {installed: {wit,observation},moved,repeated}=r,old=wit.deploymentRoot;
		assert.match(old,new RegExp("^/[^\\n]+/lb-direct-fin-wasmtime-[^/]+/"+row.id+"/wit-wasi/relocated$"));assert.equal(resolve(old),old);assert.equal(moved,resolve(old,"../../..",row.id+"-moved"));
		const {manifest,declarations,tools}=ctx;assert.deepEqual(wit.packageReceipt,manifest);assert.deepEqual(wit.declarations,declarations);
		assert.deepEqual([wit.wasmToolsVersion,wit.wasmToolsSha256,wit.libraries,wit.repeatExecutions,wit.sourceSha256],[tools.wasmVersion,tools.wasm,packages.wit.libraries,row.coldRuns,row.source]);
		validateWitInstallation({wit,observation,archive: manifest,archiveSha256: packages.wit.archive,bindingIrSha256: release.binding,runtimeIdentity: packages.wit.runtime,declarationEvidence: {modelSha256: release.model}},{cModule: "nativefin"},{source: ctx.source[row.id],validateSignatures: checkWitFinExports});
		assert.deepEqual(witFinLoaded(observation,old,wit.libraries,moved),row.cold);assert.deepEqual(witFinLoaded(repeated,moved,wit.libraries,old),row.relocated);
	}
	return normalized;
}
/**
 * Replay a WIT Fin author route.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Read a pinned file from the producer revision.
 */
export function replayWitDirectRoute(root,route,origin,blob)
{
	return replayDirectFinHostRoute(root,route,origin,blob,{verifier: witDirectVerifier,component: "nativefin",reviewSha: witFinReview,sources: witFinSources,trees: witFinTrees,settings: witFinSettings,bounds: {[host]: witFinBoundary},extraEntries: ["records"],inputs,open,trial});
}
