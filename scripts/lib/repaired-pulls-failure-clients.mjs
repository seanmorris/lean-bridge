/** @file Run five real named Pulls clients, checking the two public error alternatives and a separate diagnostic trap. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {sha256} from "../../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {inspectGapArchive} from "./candidate-npm-gap-archives.mjs";
import {faultDigest} from "./candidate-ledger-fault-contract.mjs";
import {replayFiveConsumers} from "./candidate-five-replay.mjs";
import {installSuccessorNpmSetByName} from "./successor-npm-name-install.mjs";
import {runNamedExchangeBrowsers} from "./successor-npm-exchange-browser.mjs";
import {independentExchangeReact} from "./successor-npm-exchange-clients.mjs";
/**
 * Expected observable branches for one client, including the independent cursor finalization count.
 *
 * @param alternate - Run the longer consumer in the worker and React.
 */
export const failureResult=alternate=>({validation: "TypeError",open: "open",step: "pull λ",values: alternate?[0,1]:[0],delta: alternate?402:302,retired: true});
/**
 * Read the authored effect, complete declared failure set, and terminal policy from the loaded component, not the test's name.
 *
 * @param ir - Independently checked public binding.
 */
export function pullsFailureContract(ir)
{
	const ds=ir.declarations.filter(x=>x.id==="lean:Pulls.checked");assert.equal(ds.length,1);const [d]=ds;assert.equal(d.source.declaration,"Pulls.checked");
	const ext=d.source.extensions,errors=["error:EIO.Pulls.checked","error:Step.Pulls.checked"];
	assert.deepEqual(d.failure,{mode: "declared",errors,unexpected: "poison-runtime"});
	assert.deepEqual([d.resultMode,ext["lean-lang.org/effect"],ext["lean-bridge.dev/pull-effect"]],["iterator","EIO","EIO"]);
	assert.deepEqual(ext["lean-bridge.dev/pull-protocol"],{open: "Pulls.checked",next: "Pulls.nextChecked",close: "Pulls.finish"});
	const names=["EIO_Pulls_checked","Step_Pulls_checked"];
	for(const [i,id] of errors.entries())
	{
		const matches=ir.errors.filter(e=>e.id===id);assert.equal(matches.length,1);
		assert.deepEqual([matches[0].name,matches[0].payload],[names[i],{kind: "primitive",name: "string"}]);
	}
	return {effect: "EIO",alternatives: names,unexpected: d.failure.unexpected};
}
/**
 * Install and relocate the applications. Keep test-only diagnostic bytes distinct from the two actual package assets.
 *
 * @param handoff - Intact package set.
 * @param cwd - Product toolchain, not a consumer source dependency.
 * @param route - Independent authoring route.
 * @param fault - Local file containing the pinned, intentionally trapping diagnostic.
 */
export async function runPullsFailures(handoff,cwd,route,fault)
{
	const build=await inspectGapArchive(handoff,"Pulls",route),raw=await readFile(join(handoff,build.component.path));
	const tar=readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 80<<20}),ir=tar.get("metadata/binding-ir.json");
	assert.equal(sha256(ir),build.ir);const contract=pullsFailureContract(JSON.parse(ir));
	const resolveSource=n=>n==="fault.wasm"?fault:fileURLToPath(new URL("../../tests/fixtures/repaired-pulls-failures/"+n,import.meta.url));
	const files=Object.fromEntries(["calls.mjs","calls.d.mts","typed.mts","page.mjs","worker.mjs","fault.wasm"].map(n=>[n,n]));
	const sources=Object.fromEntries(await Promise.all(Object.keys(files).map(async n=>[n,sha256(await readFile(resolveSource(n)))])));
	assert.equal(sources["fault.wasm"],faultDigest);
	const req=createRequire(join(cwd,"package.json")),toolchain={node: process.version,typescript: req("typescript/package.json").version,playwright: req("playwright/package.json").version,compiler: sha256(await readFile(req.resolve("typescript/lib/_tsc.js")))};
	const node=failureResult(false),observations={page: node,react: failureResult(true),worker: failureResult(true)};
	const report={receiptSha256: build.receipt,node,typescript: node,sourceHashes: sources,installedBytes: [build.main,build.side,faultDigest].sort()};
	const named=await replayFiveConsumers(handoff,report,cwd,toolchain,files,false,resolveSource,installSuccessorNpmSetByName);
	const engines=Object.fromEntries(["chromium","firefox","webkit"].map(k=>[k,{observations}]));
	const browsers=await runNamedExchangeBrowsers({cwd,handoff,files,pkg: "@example/pulls",report,engines,resolveSource,isolatedReact: true});
	const react=await independentExchangeReact(cwd,handoff,"@example/pulls",JSON.parse(await readFile(join(cwd,"package-lock.json"))));
	return {build,contract,sources,toolchain,named,browsers,react};
}
