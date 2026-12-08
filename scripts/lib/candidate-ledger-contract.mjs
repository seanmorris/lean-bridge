/** @file Connect Ledger's public IO and thrown EIO to the installed Wasm, source tree and declared payloads. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {ledgerTrees,ledgerReviewDigest} from "./candidate-npm-ledger-author.mjs";

export const ledgerPackage="@example/ledger-io",common={checks: 45,scalarKinds: 19,counter: 3};
export const ledgerTyped={common,branch: 4000000000,after: 4};
export const ledgerUI={react: common,text: "Total: 3",worker: common,parentAfterWorker: 4};
/**
 * Check each downstream host's evidence against the separately verified package and candidate callers.
 *
 * @param consumers - Observations from JS, strict TS and three browser engines.
 * @param facts - Authenticated package identities.
 * @param inputs - Source digests reconstructed from the candidate commit.
 */
export function checkLedgerHosts(consumers,facts,inputs)
{
	const {sources,host,browsers}=consumers,hash=x=>assert.match(x,/^[0-9a-f]{64}$/u);
	const paths={"calls.mjs": "tests/helpers/javascript-wasm-io-calls.mjs","consumer.mts": "tests/fixtures/javascript-ledger/consumer.mts","react.mjs": "tests/fixtures/javascript-ledger/react.mjs","worker.mjs": "tests/fixtures/javascript-ledger/worker.mjs"};
	assert.deepEqual(Object.keys(sources).sort(),Object.keys(paths).sort());
	for(const [name,p] of Object.entries(paths))
	{hash(inputs[p]);assert.equal(sources[name],inputs[p]);}
	assert.deepEqual(host.node,common);assert.deepEqual(host.typescript,ledgerTyped);assert.equal(host.relocated,true);
	for(const k of ["emittedSha256","compiler","source"]) hash(host[k]);hash(consumers.entry);
	assert.match(host.tsc,/^Version \d+\.\d+\.\d+$/u);assert.match(host.nodeVersion,/^v22\.\d+\.\d+$/u);
	assert.deepEqual(Object.keys(browsers).sort(),["chromium","firefox","webkit"]);
	const assets=[facts.core,facts.wasm].sort();assets.forEach(hash);assert.notEqual(assets[0],assets[1]);
	for(const b of Object.values(browsers))
	{
		assert.match(b.version,/^\d+(?:\.\d+)+$/u);
		assert.deepEqual(b.page,{observed: common,assets});assert.deepEqual(b.ui,{observed: ledgerUI,assets});
	}
}
const review=new URL("../../tests/fixtures/candidate-npm-consumers/ledger-io.binding-ir.json",import.meta.url);
/**
 * Verify the actual archives for a specific route, not a retained consumer report.
 *
 * @param set - Original npm handoff.
 * @param route - Independently reconstructed author route.
 */
export async function ledgerArchive(set,route)
{
	assert.ok(Object.hasOwn(ledgerTrees,route));
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(set,"package-set-receipt.json")});
	const [app,runtime]=receipt.packages,[profile]=receipt.profiles;assert.equal(receipt.profiles.length,1);assert.equal(receipt.packages.length,2);
	assert.deepEqual([app.name,app.version,runtime.name,profile.id],[ledgerPackage,"1.0.2","@lean-bridge/runtime","javascript-wasm-sync-io-v1"]);
	assert.equal(receipt.source.treeSha256,ledgerTrees[route]);assert.deepEqual(app.requires,[{ecosystem: "npm",name: runtime.name,version: runtime.version}]);
	const unpack=async p=>{assert.equal(p.artifacts.length,1);const {path,sha256: digest}=p.artifacts[0],bytes=await readFile(join(set,path));assert.equal(sha256(bytes),digest);return readClosedPackageTarGz(bytes,{root: "package",maxInput: 16<<20,maxBytes: 64<<20});};
	const a=await unpack(app),r=await unpack(runtime),json=(m,p)=>JSON.parse(m.get(p));
	const meta=json(a,"metadata/compiler.json"),ir=json(a,"metadata/binding-ir.json");
	assert.equal(hashBindingIr(ir),profile.bindingIrSha256);assert.equal(meta.sourceTreeSha256,ledgerTrees[route]);
	const expected=JSON.parse(await readFile(review));assert.equal(reviewedContractDifference(expected,ir),null);
	for(const [name,effect,error] of [["add","IO","error:IO.Error"],["choose","EIO","error:EIO.Ledger.choose"],["io_failure","IO","error:IO.Error"],["nested","EIO","error:EIO.RubyIO.nested"]])
	{
		const d=ir.declarations.find(x=>x.name===name);
		assert.deepEqual([d.source.extensions["lean-lang.org/effect"],d.resultMode,d.failure.mode,d.failure.errors],[effect,"value","declared",[error]]);
		if(effect==="EIO") assert.deepEqual(ir.errors.find(x=>x.id===error).payload,d.result.type);
	}
	assert.equal(meta.reviewedSourceSha256,route==="reviewed"?ledgerReviewDigest:null);
	assert.equal(a.has("metadata/review.binding-ir.json"),route==="reviewed");
	if(route==="reviewed") assert.equal(sha256(a.get("metadata/review.binding-ir.json")),ledgerReviewDigest);
	for(const f of [a,r]) for(const hook of ["preinstall","install","postinstall"]) assert.equal(json(f,"package.json").scripts?.[hook],undefined);
	assert.deepEqual(json(a,"package.json").dependencies,{[runtime.name]: runtime.version});
	const wasm=(m,name)=>{assert.deepEqual([...m.keys()].filter(p=>p.endsWith(".wasm")),[name]);const b=m.get(name);assert.deepEqual(b.subarray(0,4),Buffer.from([0,97,115,109]));return sha256(b);};
	return {route
		, receipt: result.receiptSha256
		, tree: meta.sourceTreeSha256
		, review: meta.reviewedSourceSha256
		, binding: profile.bindingIrSha256
		, declarations: sha256(a.get("index.d.ts"))
		, component: app.artifacts[0]
		, runtime: runtime.artifacts[0]
		, wasm: wasm(a,"internal/component.wasm")
		, core: wasm(r,"internal/main.wasm")
		, runtimeIdentity: profile.runtimeIdentity
	};
}
