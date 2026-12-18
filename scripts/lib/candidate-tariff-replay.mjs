/** @file Independently inspect the compiled Tariff and execute JS and strict TypeScript from its local release. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
import {inspectFiveHandoff} from "./candidate-five-handoff.mjs";
import {checkStagedQuoteIdentities,prepareStagedQuoteProject} from "../../tests/helpers/staged-quote-project.mjs";
import {checkTariffBrowser,checkTariffReport,tariffContract,tariffFiles} from "./candidate-tariff.mjs";
import {replayFiveConsumers} from "./candidate-five-replay.mjs";
import {applicationContract,applicationFiles,checkApplicationBrowser,checkApplicationReport} from "./candidate-application-callback.mjs";

const json=async p=>JSON.parse(await readFile(p)),engines=["chromium","firefox","webkit"];
/**
 * Verify each engine separately; a Chromium success is not a Firefox or WebKit run.
 *
 * @param rows - Engine launch results and version identities.
 * @param check - Check the selected suite's observed values in each realm.
 */
export function checkTariffEngines(rows,check=checkTariffBrowser)
{
	assert.deepEqual(Object.keys(rows).sort(),engines);
	for(const {version,observations} of Object.values(rows))
	{assert.match(version,/^\d+(?:\.\d+)+$/u);check(observations);}
}

/**
 * Reconstruct source inputs and authenticate the complete compiler evidence inside the delivered tarball.
 *
 * @param dir - One hosted pass with source, verified handoff, release and consumer outputs.
 * @param route - Selected author configuration.
 * @param sources - Pinned client digests.
 * @param scratch - Fresh replay directory.
 * @param app - Reconstruct the application-origin callback fixture and caller.
 */
export async function inspectTariffPass(dir,route,sources,scratch,app=false)
{
	const {report,contract,engines: browserRuns}=await json(join(dir,"consumers.json"));
	(app?checkApplicationReport:checkTariffReport)(report,sources);checkTariffEngines(browserRuns,app?checkApplicationBrowser:checkTariffBrowser);assert.equal(report.route,route);
	const handoff=join(dir,"handoff"),receipt=await json(join(handoff,"package-set-receipt.json"));
	const release=await json(join(dir,"release.json"));assert.equal(release.backend,"pinned-author-sdk");assert.deepEqual(release.packages,receipt.packages);
	const original=join(scratch,"source");await prepareStagedQuoteProject(original,route,"npm",{hostFunctions: app});
	if(app) assert.equal(sha256(await readFile(join(original,"Owned.lean"))),"a5b7145185c50be1f7984d06b262556e5ef1ec94d67b8c9bab9dbb301b074415");
	const actual=join(dir,"source"),files=(await readdir(original)).sort();
	assert.deepEqual((await readdir(actual)).sort(),files);for(const name of files) assert.deepEqual(await readFile(join(actual,name)),await readFile(join(original,name)));
	const {sourceTreeSha256}=await inspectLeanProject(original);
	assert.deepEqual([receipt.source.treeSha256,release.source.treeSha256],[sourceTreeSha256,sourceTreeSha256]);
	const checked=await inspectTariffHandoff(handoff,report,route,sourceTreeSha256,scratch,app);
	assert.deepEqual(contract,checked.contract);
	return {...checked,report: sha256(canonicalJson(report)),browsers: sha256(canonicalJson(browserRuns)),engines: browserRuns};
}

/**
 * Open both npm archives and run the compiler's own closed-inventory checker over the package metadata.
 *
 * @param handoff - Installed package set.
 * @param report - Published consumer observations.
 * @param route - Ordinary or reviewed release.
 * @param sourceTreeSha256 - Independently reconstructed input tree hash.
 * @param scratch - Fresh root for compiler metadata.
 * @param app - Require the host registration forwarding contract rather than the default package.
 */
export async function inspectTariffHandoff(handoff,report,route,sourceTreeSha256,scratch,app=false)
{
	const verify=(model,ir,profile,r)=>checkStagedQuoteIdentities(model,ir,profile,r,{hostFunctions: app});
	return inspectFiveHandoff(handoff,report,route,sourceTreeSha256,scratch,{name: "@example/tariff-quotes",verify,contract: app?applicationContract:tariffContract});
}

/**
 * Reinstall Tariff with its immutable caller and run it again after moving the installation.
 *
 * @param handoff - Archived package set.
 * @param report - Original installed observations.
 * @param cwd - Candidate checkout with locked tools.
 * @param toolchain - Original TypeScript compiler identity.
 * @param app - Select the original application callback callers.
 */
export const replayTariffConsumers=(handoff,report,cwd,toolchain,app=false)=>replayFiveConsumers(handoff,report,cwd,toolchain,app?applicationFiles:tariffFiles);
