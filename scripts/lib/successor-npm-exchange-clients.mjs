/** @file Match installed dependency graphs and relocated calls to the original package and browser engines. */
import assert from "node:assert/strict";
import {mkdtemp,mkdir,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {installSuccessorNpmSetByName} from "./successor-npm-name-install.mjs";

/**
 * Recreate React's offline install independently, including the exact framework files from the product lock.
 *
 * @param cwd - Clean product checkout.
 * @param handoff - Selected route's authenticated release.
 * @param pkg - Expected component name.
 * @param lock - Product lockfile read from the fixed commit.
 */
export async function independentExchangeReact(cwd,handoff,pkg,lock)
{
	const {browserFrameworkArchives}=await import(pathToFileURL(join(cwd,"tests/helpers/type-corpus-browser.mjs")));
	const scratch=await mkdtemp(join(tmpdir(),"lb-verify-exchange-react-"));
	try
	{
		const base=join(scratch,"feed"),app=join(scratch,"application");await mkdir(app);
		const framework=await browserFrameworkArchives(base),resolved=await installSuccessorNpmSetByName(app,handoff,pkg,{base,framework,lock});
		return {framework,resolved};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
/**
 * Reject a substituted package, optional framework in a plain app, missing realm or second deployment.
 *
 * @param recorded - Authenticated named-input observation for one caller and route.
 * @param evidence - Independently reproduced and separately authenticated counterparts.
 */
export function checkExchangeNpmClient(recorded,evidence)
{
	const {facts,node,react,pkg,report,engines,plainEntry,reactEntry="page.mjs"}=evidence;
	assert.deepEqual(recorded.node,node);assert.equal(recorded.receipt,facts.receipt);
	const rt="@lean-bridge/runtime",graph=node.resolved;assert.deepEqual(graph.direct,{[pkg]: "1.0.0"});
	assert.deepEqual(Object.keys(graph.packages).sort(),[pkg,rt].sort());
	assert.deepEqual([graph.packages[pkg].archive,graph.packages[rt].archive],[facts.component,facts.runtime]);
	assert.deepEqual(graph.packages[pkg].dependencies,{[rt]: graph.packages[rt].version});
	assert.deepEqual(Object.keys(react.resolved.direct).sort(),[pkg,"react","react-dom"].sort());
	assert.deepEqual(Object.keys(react.resolved.packages).sort(),[pkg,rt,"react","react-dom","scheduler"].sort());
	for(const [key,value] of Object.entries(graph.packages))assert.deepEqual(react.resolved.packages[key],value);
	assert.ok(react.resolved.packages["react-dom"].dependencies.scheduler);
	assert.deepEqual(Object.keys(recorded.browsers).sort(),["plain","react"]);
	const assets=[facts.core,facts.main].sort();assert.deepEqual(report.installedBytes,assets);
	const hosts=["chromium","firefox","webkit"];assert.deepEqual(Object.keys(engines).sort(),hosts);
	for(const [kind,row] of Object.entries(recorded.browsers))
	{
		const framework=kind==="react";assert.deepEqual(row.assets,assets);assert.deepEqual(row.resolved,framework?react.resolved:graph);
		assert.deepEqual(row.framework,framework?react.framework:[]);assert.equal(row.entrySha256,framework?report.sourceHashes[reactEntry]:plainEntry);
		assert.deepEqual(Object.keys(row.first).sort(),hosts);assert.deepEqual(row.relocated,row.first);
		for(const engine of hosts)
		{
			const {version,observations}=engines[engine];
			assert.deepEqual(row.first[engine],{version,observations: framework?observations:{page: observations.page,worker: observations.worker}});
		}
	}
}
