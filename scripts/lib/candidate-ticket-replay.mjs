/** @file Reconstruct author inputs and validate the original Ticket and incoming-function consumers. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {ownedDotnetCallbacksReviewedIr} from "../../tests/helpers/owned-dotnet-callback-fixture.mjs";
import {verifyIncomingFunction} from "../../tests/helpers/npm-incoming-package.mjs";
import {inspectFiveHandoff} from "./candidate-five-handoff.mjs";
import {checkTicketBrowser,checkTicketReport,ticketContract,ticketSuites} from "./candidate-ticket.mjs";

/**
 * Recreate the ordinary project (or the configuration and IR used for the reviewed project)
 * from the immutable candidate, without using any uploaded project files.
 *
 * @param scratch - Fresh replay directory.
 * @param route - Ordinary source or reviewed IR.
 * @param blob - Read the named file from the immutable candidate tree.
 */
export async function ticketSourceTree(scratch,route,blob)
{
	assert.ok(["ordinary","reviewed"].includes(route));const dir=join(scratch,"source");await mkdir(dir);
	const prefix="tests/fixtures/onboarding/owned-dotnet-callables/";
	for(const name of ["Owned.lean","lakefile.toml","lean-toolchain","lean-bridge.exports.json"])
	{
		const original=blob(prefix+name);
		await writeFile(join(dir,name),route==="reviewed" && name==="lean-bridge.exports.json"?canonicalJson({schemaVersion: 1,modules: ["Owned"]}):original,{flag: "wx"});
	}
	if(route==="reviewed") await writeFile(join(dir,"api.binding-ir.json"),canonicalJson(ownedDotnetCallbacksReviewedIr()),{flag: "wx"});
	return (await inspectLeanProject(dir)).sourceTreeSha256;
}

/**
 * Authenticate both package archives once and bind both client reports to their installed bytes.
 *
 * @param handoff - Complete original npm package set.
 * @param route - Selected author route.
 * @param tree - Reconstructed author project hash.
 * @param scratch - Fresh compiler metadata directory.
 * @param checks - Original reports and three-engine observations for each client.
 * @param sources - Candidate input digests for both clients.
 */
export async function inspectTicketHandoff(handoff,route,tree,scratch,checks,sources)
{
	assert.deepEqual(Object.keys(checks).sort(),[...ticketSuites].sort());const reports={};
	const a=checks.ticket.report,facts=await inspectFiveHandoff(handoff,a,route,tree,scratch,{name: "owned-aggregates",verify: verifyIncomingFunction,contract: ticketContract});
	for(const suite of ticketSuites)
	{
		const {report,contract,engines}=checks[suite];
		assert.deepEqual(facts.contract,contract);checkTicketReport(suite,report,sources[suite]);
		for(const k of ["route","bindingIrSha256","reviewedSourceSha256","receiptSha256","archives","installedBytes"]) assert.deepEqual(report[k],a[k],k);
		assert.deepEqual(Object.keys(engines).sort(),["chromium","firefox","webkit"]);
		for(const {version,observations} of Object.values(engines))
		{assert.match(version,/^\d+(?:\.\d+)+$/u);checkTicketBrowser(suite,observations);}
		reports[suite]={report: sha256(canonicalJson(report)),engines,browsers: sha256(canonicalJson(engines))};
	}
	return {...facts,consumers: reports};
}
