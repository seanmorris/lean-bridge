/** @file Reopen the four nested package selections; exercise each under its own public contract. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {nestedCheckedRecordNpmRoutes} from "../../tests/helpers/nested-checked-record-npm-fixture.mjs";
import {validateNestedCheckedRecordBrowserObservation} from "../../tests/helpers/nested-checked-record-browser-fixture.mjs";
import {npmContractArchive} from "./candidate-npm-contracts.mjs";
import {dependentBrowsers} from "./candidate-dependent-contract.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {checkNestedBrowserSelection} from "./candidate-nested-browser-cells.mjs";
import {nestedFieldLean,nestedFinField,nestedFinJs} from "./candidate-nested-fin-field.mjs";
import {reinstallRecordClients} from "./repaired-npm-record-clients.mjs";
import {runStrictFinFieldCaller} from "./candidate-ts-records.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";
import {replayNamedSignatureConsumers} from "./successor-npm-signature-replay.mjs";

const checker="scripts/check-nested-checked-record-browser-ci.mjs",json=async p=>JSON.parse(await readFile(p));
/**
 * Require the actual product caller and author, plus a separately reviewed strict caller for each API mode.
 *
 * @param blob - Read a tracked blob at the exact product revision.
 */
export async function namedNestedInputs(blob)
{
	const caller=blob("tests/fixtures/nested-checked-record-consumers/javascript.mjs").toString();
	const typed=async name=>sha256(await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/nested-"+name+".ts",import.meta.url)));
	const sources={caller: nestedFinJs(caller),lean: sha256(blob("tests/fixtures/onboarding/nested-checked-records/NestedCheckedRecords.lean")),checker: sha256(blob(checker)),full: await typed("full"),resultOnly: await typed("result-only"),fin: await typed("fin-field")};
	assert.deepEqual(sources,{caller: "abf9e5b9f2e2fe6622cdd39e1f594e3d14ca9a345b0bed435a50bfe8f308c751",lean: nestedFieldLean,checker: "6b7552bf88794aba3aba250703527653eff232483c5948effd16cb3c0e358df3",full: "e14143d4201efa1e8731c8fb2326685810239dc70b9e0407112ef847504d6459",resultOnly: "62292fa69a29b04a6790a7fef6564b3075c70a3c04a5f6b0a8ac79a345042528",fin: "779b2956a2700bd3689cd8881ca7c92f3b288b084c4d30d19469f3f4eab05295"});
	return {caller,sources};
}
/**
 * Check original TAP and both author builds, install by public name, and compare original
 * browser observations with the independent application for the same mode and engine.
 *
 * @param opts - Product checkout, original upload, downstream callers, toolchain and optional hosted transcripts.
 */
export async function inspectNamedNestedClients(opts)
{
	const {cwd,folder,candidate,verifier,inputs,load,lock,nodeOnly=false,hosted,independent}=opts,rows=[];
	for(const route of nestedCheckedRecordNpmRoutes)
	{
		const full=route.endsWith("-full"),mode=full?"full":"result-only",path=route.startsWith("ordinary-")?"ordinary-source":"reviewed-ir";
		const data=join(folder,"records",route),tests=join(folder,route),handoff=join(data,"handoff");
		const runtime=join(tests,"runtime-before.json");assert.deepEqual(await readFile(runtime),await readFile(join(tests,"runtime-after.json")));
		const flags=["producer","npm-checker","consumer","checker"].flatMap(k=>["--"+k,candidate]);
		const taps=["npm","browser","controls"].flatMap(n=>["--"+n+"-tap",join(tests,n+".tap")]);
		const raw=execFileSync(process.execPath,[checker,"--route",route,...flags,"--directory",data,...taps,"--runtime",runtime],{cwd,maxBuffer: 4<<20});
		assert.deepEqual(raw,await readFile(join(tests,"verification.json")));
		const accepted=JSON.parse(raw),report=await json(join(data,"report.json")),build=report.builds[0];
		assert.deepEqual(report.builds,[build,build]);assert.deepEqual([report.apiMode,report.producerCommit],[mode,candidate]);
		const suite="nested-"+mode,facts=await npmContractArchive(handoff,suite,inputs.caller,path);
		assert.deepEqual([facts.binding,facts.ir,facts.receipt,facts.component,facts.runtime,facts.positions],[build.bindingIrSha256,build.bindingIrFileSha256,build.receiptSha256,build.componentArchiveSha256,build.runtimeArchiveSha256,report.positions]);
		const scratch=await mkdtemp(join(tmpdir(),"lb-nested-by-name-"));
		try
		{
			const opts={handoff,scratch,route: path,facts,load,lock,contractSuite: suite,contractCaller: inputs.caller};
			const old=hosted?.rows.find(v=>v.route===route),clients=independent?await reinstallRecordClients(opts,old,independent,cwd):hosted?await replayNamedSignatureConsumers(opts,old.clients):await runDependentConsumers({...opts,nodeOnly});
			const t=clients.profiles["node-typescript"],js=clients.profiles["node-javascript"];
			assert.deepEqual([clients.original,t.sourceSha256,t.resolved],[inputs.sources.caller,full?inputs.sources.full:inputs.sources.resultOnly,js.resolved]);
			const row={route,accepted,build,typescript: t,positions: facts.positions,callers: report.callers,original: sha256(raw)};
			checkNestedBrowserSelection(row,candidate);
			let fin;
			if(full)
			{
				const ir=await readFile(join(data,"build-0/binding/binding-ir.json"));assert.equal(sha256(ir),facts.ir);
				const contract=nestedFinField(JSON.parse(ir)),typed=await runStrictFinFieldCaller(handoff,installSuccessorNpmByName);
				assert.deepEqual([typed.sourceSha256,typed.relocated,typed.resolved,typed.component,typed.runtime,typed.receiptSha256,typed.declarationsSha256],[inputs.sources.fin,true,js.resolved,facts.component,facts.runtime,facts.receipt,facts.declarations]);
				if(hosted)
				{assert.match(old.fin.typed.node,/^v22\.\d+\.\d+$/u);typed.node=old.fin.typed.node;}
				fin={contract,typed};
			}
			if(!nodeOnly)for(const profile of dependentBrowsers)
			{
				const prior=await json(join(data,"browser",profile,"report.json"));
				assert.deepEqual([prior.route,prior.corpusSha256,prior.receiptSha256],[route,clients.original,facts.receipt]);
				for(const {engine,variant,observation} of clients.profiles[profile].browser.executions)
				{
					const hits=prior.browser.executions.filter(v=>v.engine===engine&&v.variant===variant);assert.equal(hits.length,1);
					const o=hits[0].observation;validateNestedCheckedRecordBrowserObservation(o,profile,route);assert.equal(o.hostVersion,observation.hostVersion);
					for(const [k,v] of Object.entries(js.observation))assert.equal(o.results[k],v);
				}
			}
			rows.push({route,accepted,build,original: row.original,callers: row.callers,facts,clients,...fin?{fin}:{}});
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.equal(new Set(rows.map(v=>v.facts.component)).size,4);assert.equal(new Set(rows.map(v=>v.facts.runtime)).size,1);
	const r={schemaVersion: 1,candidate,verifier,sources: inputs.sources,rows};if(hosted)assert.deepEqual(r,hosted);return r;
}
