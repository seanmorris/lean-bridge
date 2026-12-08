/** @file Check the installed Packet.digit bound on both routes, from the original uploads and fresh strict TS. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hashBindingIr } from "../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { readClosedPackageTarGz } from "../tests/helpers/closed-package-tar.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { addNestedBrowserCells } from "./lib/candidate-nested-browser-cells.mjs";
import { nestedFieldLean,nestedFinField,nestedFinJs } from "./lib/candidate-nested-fin-field.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { runStrictFinFieldCaller } from "./lib/candidate-ts-records.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out && !extra.length,"Expected fresh receipt filename and optional original ZIP");
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
const ledger=JSON.parse(read("ledger")),parent=JSON.parse(read("nested-record-npm"));assert.equal(addNestedBrowserCells(new Map(),ledger,read),40);
const lean=execFileSync("git",["show",corpusCandidate+":tests/fixtures/onboarding/nested-checked-records/NestedCheckedRecords.lean"]);
assert.equal(sha256(lean),nestedFieldLean);assert.ok(lean.toString().includes("structure Packet where\n  digit : Fin 10\n"));
const a=parent.hosted.artifact,routes=[];
await withBoundedCandidateArchive({id: a.id,size_in_bytes: a.bytes,digest: a.apiDigest},zip,100,async root=>{
	for(const b of parent.routes.filter(r=>r.route.endsWith("-full")))
	{
		const base=join(root,"records",b.route),file=p=>readFile(join(base,p)),js=await file("callers/check.mjs"),caller=nestedFinJs(js.toString());
		assert.equal(caller,b.callers["check.mjs"]);const handoff=join(base,"handoff"),rawReceipt=await file("handoff/component-package-receipt.json");
		assert.equal(sha256(rawReceipt),b.build.receiptSha256);
		const receipt=JSON.parse(rawReceipt),component=await file("handoff/"+receipt.package.archive);
		assert.equal(sha256(component),b.build.componentArchiveSha256);
		const app=readClosedPackageTarGz(component,{root: "package",maxInput: 16<<20,maxBytes: 64<<20}),bytes=app.get("metadata/binding-ir.json");
		assert.equal(sha256(bytes),b.build.bindingIrFileSha256);const ir=JSON.parse(bytes);assert.equal(hashBindingIr(ir),b.build.bindingIrSha256);
		for(const n of [0,1]) assert.deepEqual(await file("build-"+n+"/binding/binding-ir.json"),bytes);
		const raw=await file("report.json"),node=JSON.parse(raw),reports={"node-javascript": sha256(raw)};
		assert.deepEqual(node.builds,[b.build,b.build]);assert.equal(node.producerCommit,corpusCandidate);assert.equal(node.callers["check.mjs"],caller);
		assert.deepEqual(node.observations.map(o=>o.relocated),[false,true]);assert.ok(node.offlineInstall && node.compilerFreePath && node.sourceRemovedBeforeInstallation);
		const counts=Object.fromEntries(["checks","rejections","calls","snapshots","recoveries"].map(k=>[k,b.accepted[k]]));
		for(const o of node.observations)
		{
			assert.deepEqual([o.result.code,o.result.stderr],[0,""]);assert.deepEqual(JSON.parse(o.result.stdout),counts);
		}
		for(const h of ["browser-javascript","browser-react","browser-worker"])
		{
			const sub="browser/"+h+"/",report=await file(sub+"report.json"),r=JSON.parse(report);reports[h]=sha256(report);
			assert.deepEqual(await file(sub+"check.mjs"),js);assert.deepEqual(await file(sub+"installed-binding-ir.json"),bytes);
			assert.deepEqual([r.profile,r.route,r.producerCommit,r.consumerCommit,r.corpusSha256,r.bindingIrSha256,r.receiptSha256],[h,b.route,corpusCandidate,corpusCandidate,caller,b.build.bindingIrSha256,b.build.receiptSha256]);
			assert.ok(r.offlineInstall && r.compilerFreePath && r.sourceRemovedBeforeInstallation);
			const phases=h==="browser-react" ? ["first","remount-1","remount-2"] : h==="browser-worker" ? ["first","rerun","worker-restart"] : ["first","rerun"];
			for(const phase of phases)
			{
				const observations=r.observations.filter(o=>o.phase===phase && o.variant==="production");
				assert.deepEqual(observations.map(o=>o.engine).sort(),["chromium","firefox","webkit"]);
				for(const {engine,observation: o} of observations)
				{
					assert.deepEqual([o.hostVersion,o.profile,o.realm],[b.accepted.browserVersions[engine],h,h==="browser-worker" ? "dedicated-worker" : "window"]);
					assert.deepEqual(o.results,{...counts,module: "nestedcheckedrecords",route: b.route,resultOnly: false});
				}
			}
		}
		const contract=nestedFinField(ir),typed=await runStrictFinFieldCaller(handoff);
		assert.deepEqual([typed.component,typed.runtime,typed.declarationsSha256],[b.build.componentArchiveSha256,b.build.runtimeArchiveSha256,b.typescript.declarationsSha256]);
		routes.push({route: b.route,build: b.build,contract,caller,typed,reports});
	}
	const bytes=canonicalJson({schemaVersion: 1,scope: "installed-npm-nested-fin-field",candidate: corpusCandidate,parent: ledger.nestedBrowser.sha256,lean: sha256(lean),upload: a.id,zip: a.sha256,routes});
	await writeFile(out,bytes,{flag: "wx"});console.log("Nested Fin fields: "+sha256(bytes));
});
