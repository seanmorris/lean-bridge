/** @file Check the erased Lean parameters against the installed one-argument JS and TypeScript API. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {validateDirectProofErasureBrowserObservation} from "../../tests/helpers/direct-proof-erasure-browser.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
import {npmContractArchive,npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {replayNamedSignatureConsumers} from "./successor-npm-signature-replay.mjs";
import {reinstallRecordClients} from "./repaired-npm-record-clients.mjs";

const checker="scripts/check-direct-proof-erasure-npm-ci.mjs";
/**
 * Pin the original Lean, checker, unmodified JS caller and strict TypeScript program.
 *
 * @param blob - Read from the fixed product.
 */
export async function namedDirectProofInputs(blob)
{
	const caller=blob("tests/fixtures/direct-proof-erasure-consumers/javascript.mjs").toString();
	const sources={caller: sha256(caller),lean: sha256(blob("tests/fixtures/onboarding/direct-proof-erasure/DirectProofErasure.lean")),checker: sha256(blob(checker)),typed: sha256(await readFile(new URL("../../tests/fixtures/candidate-npm-consumers/direct-proof-erasure.ts",import.meta.url)))};
	assert.deepEqual(sources,{caller: "c58379dadc7744f6736b4fad9492af2855136993e553960de661544463cbf4b9",lean: "e2ecffaa369035c0e3684dedd198d94da3add1b7c3979f33339d203b7409f500",checker: "788a064ec9f50fa9a4a3e99abaea53e368cde0a5c1d0cd8ec8bfc915d9d5771a",typed: "2c4b6f4c9f0ee80feac7cd82a9ba7ef9c557b7b630eeeb014c39952af69511c9"});
	return {caller,sources};
}
/**
 * Compare each public installation and its browser results with the matching source selection;
 * a rejected proof-valued export is a different, compiler-only control.
 *
 * @param opts - Checkout, original archive, exact caller sources and optional hosted observations.
 */
export async function inspectNamedDirectProof(opts)
{
	const {cwd,folder,candidate,verifier,inputs,load,lock,nodeOnly=false,hosted,independent}=opts,rows=[];
	for(const route of ["ordinary","reviewed"])
	{
		const path=route==="ordinary"?"ordinary-source":"reviewed-ir",dir=join(folder,route),data=join(dir,"records"),handoff=join(data,"handoff");
		const tap=join(dir,"run.tap"),tapBytes=await readFile(tap);checkCorpusTap(tapBytes.toString(),"installed direct proof-erasure npm packages reproduce and relocate "+route);
		const raw=execFileSync(process.execPath,[checker,"--route",route,"--producer",candidate,"--directory",data,"--tap",tap],{cwd,maxBuffer: 4<<20});
		assert.deepEqual(raw,await readFile(join(dir,"verified.json")));
		const accepted=JSON.parse(raw);assert.deepEqual(accepted,{route,producerCommit: candidate,checks: 1005,rejections: 4,executions: 2,profiles: npmContractProfiles,browserProfiles: 3});
		const reportBytes=await readFile(join(data,"report.json")),report=JSON.parse(reportBytes),build=report.builds[0];assert.deepEqual(report.builds,[build,build]);
		assert.equal(report.independentBuilds,2);assert.equal(sha256(await readFile(join(data,"check.mjs"))),inputs.sources.caller);
		const facts=await npmContractArchive(handoff,"direct-proof",inputs.caller,path);
		assert.deepEqual([facts.binding,facts.ir,facts.receipt,facts.component,facts.runtime,facts.declarations,build.erasedProofs,build.runtimeParameters],[build.bindingIrSha256,build.bindingIrFileSha256,build.receiptSha256,build.componentArchiveSha256,build.runtimeArchiveSha256,report.declarationsSha256,2,1]);
		const scratch=await mkdtemp(join(tmpdir(),"lb-erased-by-name-"));
		try
		{
			const options={handoff,scratch,route: path,facts,load,lock,contractSuite: "direct-proof",contractCaller: inputs.caller};
			const old=hosted?.rows.find(v=>v.route===route),clients=independent?await reinstallRecordClients(options,old,independent,cwd):hosted?await replayNamedSignatureConsumers(options,old.clients):await runDependentConsumers({...options,nodeOnly});
			const ts=clients.profiles["node-typescript"],js=clients.profiles["node-javascript"];
			assert.deepEqual([clients.original,ts.sourceSha256,ts.resolved,js.observation],[inputs.sources.caller,inputs.sources.typed,js.resolved,report.node[0].result]);
			if(!nodeOnly)for(const prior of report.browser.reports)for(const v of clients.profiles[prior.profile].browser.executions)
			{
				const matches=prior.browser.executions.filter(b=>b.engine===v.engine&&b.variant===v.variant);assert.equal(matches.length,1);
				const o=matches[0].observation;validateDirectProofErasureBrowserObservation(o,prior.profile);assert.equal(o.hostVersion,v.observation.hostVersion);
				assert.deepEqual(o.results,{module: "direct-proof-erasure",...v.observation.results});
			}
			rows.push({route,accepted,build,original: sha256(raw),report: sha256(reportBytes),tap: sha256(tapBytes),facts,clients});
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	assert.notEqual(rows[0].facts.component,rows[1].facts.component);assert.equal(rows[0].facts.runtime,rows[1].facts.runtime);
	const r={schemaVersion: 1,candidate,verifier,sources: inputs.sources,rows};if(hosted)assert.deepEqual(r,hosted);return r;
}
