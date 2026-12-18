/** @file Open authenticated Workshop handoffs for a fresh, compiler-free installed application. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,readFile,rename,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {promisify} from "node:util";
import {sha256} from "../../src/capsule/node.mjs";
import {exchangeGuests} from "./candidate-wit-exchange-guests.mjs";
import {exchangeUpload} from "./candidate-wit-exchange-origin.mjs";

const run=promisify(execFile),stem="workshop-1.0.0-wit-wasi";
export const workshopOriginHash="f945019e9fb594a293797f124f4927aa5e056bbcae67d535bb2b02497ce33b04";
/**
 * Authenticate the complete original CI upload before extracting anything.
 *
 * @param repo - Verifier source root.
 * @param zip - Original hosted upload.
 * @param wasm - Downstream compiler for the application, never the publisher.
 */
export async function workshopOrigin(repo,zip,wasm)
{
	const raw=await readFile(join(repo,"docs/evidence/candidate-226b7fe8/wit-exchange.json")),upload=await readFile(zip);
	assert.equal(sha256(raw),workshopOriginHash);assert.equal(upload.length,exchangeUpload.size_in_bytes);
	assert.equal("sha256:"+sha256(upload),exchangeUpload.digest);const r=JSON.parse(raw);
	assert.equal((await run(wasm,["--version"])).stdout.trim(),r.tools.wasmTools);return r;
}
/**
 * Check the receipt, sidecar, archive, installed IR and providers; relocate the complete SDK.
 *
 * @param options - Source identities, package route and fresh private working directory.
 * @param options.repo - Verifier source root.
 * @param options.zip - Authenticated producer upload.
 * @param options.wasm - Wasm tools used to build only the downstream guests.
 * @param options.root - Private replay directory.
 * @param options.route - Ordinary Lean source or reviewed IR handoff.
 * @param options.origin - Pinned baseline verified by workshopOrigin.
 */
export async function installedWorkshop({repo,zip,wasm,root,route,origin})
{
	assert.ok(["ordinary","reviewed"].includes(route));
	const p=origin.client.packages[route],base="first/"+route+"/",member=base+"archives/"+stem+".tar.gz",rec=base+"package-set-receipt.json";
	const stage=join(root,route),sdk=join(root,"moved "+route),app=join(root,"application "+route);
	await run("unzip",["-q",zip,member,rec,rec+".sha256","-d",root]);
	const raw=await readFile(join(root,rec));assert.equal(sha256(raw),p.receipt);
	assert.equal((await readFile(join(root,rec+".sha256"),"utf8")).trim(),p.receipt+"  package-set-receipt.json");
	const archive=join(root,member),bytes=await readFile(archive),[artifact]=JSON.parse(raw).packages[0].artifacts;
	assert.deepEqual([artifact.path,artifact.bytes,artifact.sha256],["archives/"+stem+".tar.gz",bytes.length,p.archive]);assert.equal(sha256(bytes),p.archive);
	await mkdir(stage);await run("tar",["-xzf",archive,"--no-same-owner","--no-same-permissions","-C",stage]);
	await rename(join(stage,stem),sdk);
	assert.equal(sha256(await readFile(join(sdk,"share/lean-bridge/binding-ir.json"))),p.publicIr);
	const {names,hashes}=await exchangeGuests(repo,join(sdk,"wit"),app,wasm);
	for(const [id,digest] of Object.entries(hashes))assert.equal(digest,origin.client.guests[id]);
	return {names,app,runner: join(sdk,p.runner),archive: p.archive,receipt: p.receipt,ir: p.publicIr};
}
/**
 * Compile only a consumer, validate its component type, and run the shipped executable.
 *
 * @param sdk - Installed route and its guest interface names.
 * @param wasm - Downstream tool.
 * @param id - Private client artifact basename.
 * @param source - WAT template for the test.
 */
export async function workshopClient(sdk,wasm,id,source)
{
	const {app,names,runner}=sdk,wat=source.replace(/@(OBJECTS|TASKS|API)@/gu,(_,key)=>names[key]);
	assert.ok(!/@[A-Z_]+@/u.test(wat));await writeFile(join(app,id+".wat"),wat,{flag: "wx"});
	await run(wasm,["parse",id+".wat","-o",id+".wasm"],{cwd: app});await run(wasm,["validate","--features","all",id+".wasm"],{cwd: app});
	const guest=sha256(await readFile(join(app,id+".wasm")));
	const env={PATH: "/no-author-tools",LANG: "C",LEAN_NUM_THREADS: "1",RAYON_NUM_THREADS: "1"};
	const launch=()=>run(runner,["owner.wasm","echo.wasm",id+".wasm"],{cwd: app,env,timeout: 20000});
	return {guest,launch};
}
