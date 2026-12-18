/** @file Bind original checked callbacks and an explicit proof probe to actual by-name npm installations. */
import assert from "node:assert/strict";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {npmCheckedSuites} from "./candidate-npm-checked.mjs";
import {checkedCallbackCases} from "./candidate-npm-checked-positions.mjs";
import {npmContractArchive} from "./candidate-npm-contracts.mjs";
import {inspectProofHandoff,proofCaller,proofLean,proofSuite} from "./candidate-npm-callback-proof.mjs";
import {checkedNamedSource,checkedNamedContracts,intervalKeys} from "./successor-npm-checked-contract.mjs";
import {dependentBrowsers} from "./candidate-dependent-contract.mjs";
import {runDependentConsumers} from "./candidate-dependent-install.mjs";
import {replayNamedSignatureConsumers} from "./successor-npm-signature-replay.mjs";
import {runStrictCallbackProofCaller} from "./candidate-ts-records.mjs";
import {installSuccessorNpmByName} from "./successor-npm-name-install.mjs";

const digest=o=>sha256(canonicalJson(o)),json=async p=>JSON.parse(await readFile(p));
/**
 * Supply immutable source identities separately from the producer's claimed results.
 *
 * @param suite - One of the two checked callback contracts.
 * @param blob - Reader from the clean product's commit.
 */
export async function namedCallbackInputs(suite,blob)
{
	const s=checkedCallbackCases[suite],cfg=npmCheckedSuites[suite];assert.ok(s&&cfg);const proof=suite===proofSuite;
	const lean=blob("tests/fixtures/onboarding/"+(proof?"callback-checked-records":"callback-subtypes")+"/"+s.module+".lean"),original=blob("tests/fixtures/"+cfg.caller+"/javascript.mjs").toString();
	const local=n=>readFile(new URL("../../tests/fixtures/candidate-npm-consumers/"+n,import.meta.url));
	const extra=proof?(await local("callback-proof.mjs")).toString():null,caller=checkedNamedSource(suite,original,extra);
	assert.deepEqual([sha256(lean),sha256(original),sha256(await local(cfg.pkg+".ts"))],[proof?proofLean:"4eef12901f9b50dbecd449a8f03c112a5e9977618093637cb9e2a22fee7359f6",proof?proofCaller:"648780ecba3a45cb2138afa3cb6cb58bc577dae4b84c73607bf127e2ba482f34",s.source]);
	const sources={lean: sha256(lean),original: sha256(original),caller: sha256(caller),typed: s.source};
	if(proof)
	{
		sources.probe=sha256(extra);sources.proofTypes=sha256(await local("callback-proof.ts"));
		assert.deepEqual([sources.probe,sources.proofTypes],["3d9dca49617ea745088c118030343c7ea1e0c1c5a16a808a833abad841fb4525","0a8f9721bba147904a730b00a37b7412e521e91ea6935ba2ac32bb013aeecc94"]);
	}
	return {lean,caller,sources};
}
/**
 * Reopen both builds and execute the five hosts. During independent replay, rerun JS/TS and
 * validate each hosted browser's original observations rather than fabricating local browser evidence.
 *
 * @param opts - Original comparisons, fixture sources, verified package handoffs and downstream toolchain.
 * @param opts.folder - Authenticated artifact or completed producer output.
 * @param opts.comparison - Original build results, independently reconstructed on replay.
 * @param opts.inputs - Immutable source facts.
 * @param opts.lock - Product lockfile for React.
 * @param opts.load - Import helper from the fixed product.
 * @param opts.nodeOnly - Local historical diagnostic, never an inventory receipt.
 * @param opts.hosted - Original named transcripts during replay.
 */
export async function checkNamedCallbackClients({folder,comparison,inputs,lock,load,nodeOnly=false,hosted})
{
	const {suite}=comparison,proof=suite===proofSuite,cfg=npmCheckedSuites[suite],s=checkedCallbackCases[suite];
	const archives=[],routes=["ordinary","reviewed"];assert.deepEqual(comparison.rows.map(v=>v.route),routes);
	const packageReports={};
	for(const pass of ["first","second"])
	{
		const raw=await readFile(join(folder,pass,"records/report.json"));assert.equal(sha256(raw),comparison.originals[pass].checks.report);
		const report=JSON.parse(raw);assert.equal(report.producerCommit,comparison.candidate);assert.deepEqual(report.expected,{checks: cfg.checks,rejections: cfg.rejections,callbackCalls: cfg.callbackCalls});packageReports[pass]=report;
	}
	for(const row of comparison.rows)
	{
		const route=row.route,path=route==="ordinary"?"ordinary-source":"reviewed-ir",old=hosted?.routes.find(v=>v.route===route);
		const hand=pass=>join(folder,pass,"records",route,"handoff"),handoff=hand("first");
		const inspect=pass=>npmContractArchive(hand(pass),suite,inputs.caller,path);
		const facts=await inspect("first");assert.deepEqual(await inspect("second"),facts);
		assert.deepEqual([facts.binding,facts.component,facts.runtime,facts.receipt,facts.ir,facts.declarations],[row.binding,row.component,row.runtime,row.receipt,row.ir,row.typed.declarationsSha256]);
		const scratch=await mkdtemp(join(tmpdir(),"lb-checked-by-name-"));
		try
		{
			const options={scratch,handoff,load,facts,lock,route: path,contractSuite: suite,contractCaller: inputs.caller};
			const clients=hosted?await replayNamedSignatureConsumers(options,old.clients):await runDependentConsumers({...options,nodeOnly});
			const js=clients.profiles["node-javascript"],typed=clients.profiles["node-typescript"];
			assert.equal(clients.original,inputs.sources.caller);assert.deepEqual(js.observation,checkedNamedContracts[suite][2]);
			assert.deepEqual(typed.result,{argument: s.argument,reply: s.reply,recovered: s.recovered,badArgument: true,badReply: true});
			assert.deepEqual([typed.sourceSha256,typed.result,typed.emittedSha256],[s.source,row.typed.result,row.typed.emittedSha256]);
			const result={route,facts,clients};
			if(proof)
			{
				const arc=await inspectProofHandoff(handoff,{...row,contract: facts},inputs.lean);
				const ts=await runStrictCallbackProofCaller(handoff,installSuccessorNpmByName);
				assert.deepEqual([ts.sourceSha256,ts.resolved,ts.result,ts.relocated],[inputs.sources.proofTypes,js.resolved,intervalKeys,true]);
				assert.deepEqual([ts.component,ts.runtime,ts.receiptSha256,ts.declarationsSha256],[facts.component,facts.runtime,facts.receipt,facts.declarations]);
				if(hosted)
				{assert.match(old.proof.typescript.node,/^v22\.\d+\.\d+$/u);assert.equal(ts.node,process.version);ts.node=old.proof.typescript.node;}
				result.proof={...arc,typescript: ts};
			}
			for(const pass of ["first","second"])
			{
				const prior=packageReports[pass].routes[route];assert.deepEqual(prior.node,{...packageReports[pass].expected,relocations: 2});assert.equal(prior.typescript,true);
				if(nodeOnly)continue;
				for(const profile of dependentBrowsers)
				{
					const [b]=prior.browsers.filter(v=>v.profile===profile);
					assert.deepEqual(await json(join(folder,pass,"records",route,profile+".json")),b);
					for(const v of clients.profiles[profile].browser.executions)
					{
						const hits=b.browser.executions.filter(e=>e.engine===v.engine&&e.variant===v.variant);assert.equal(hits.length,1);
						const original=hits[0].observation,{proof: observed,...counts}=v.observation.results;
						assert.deepEqual(original.results,{route,...counts});assert.equal(original.hostVersion,v.observation.hostVersion);
						if(proof)assert.deepEqual(observed,intervalKeys);else assert.equal(observed,undefined);
					}
				}
			}
			archives.push(result);
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	const r={schemaVersion: 1,suite,candidate: comparison.candidate,verifier: comparison.verifier,comparison: digest(comparison),sources: inputs.sources,routes: archives};
	if(hosted)assert.deepEqual(r,hosted);return r;
}
