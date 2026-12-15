/** @file Inspect the released managed APIs, all package members, and the original independent installation traces. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {managedFinSettings,managedFinTrees,managedFinSources,managedFinHosts} from "./candidate-managed-direct-fin.mjs";
import {managedFinBounds,managedDirectFinTrial,checkManagedFinTools,managedFinJvmSurface,checkFinClr} from "./candidate-managed-direct-fin-trial.mjs";
import {inspectManagedHandoff} from "./candidate-managed-specialization-replay.mjs";
import {readPackageMetadata} from "./candidate-owned-nuget-surface.mjs";

import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {replayDirectFinHostRoute} from "./candidate-direct-fin-host-replay.mjs";

export const managedDirectVerifier="6b7c6fdef9a4a0c59fcd5a4c66c09a42d54ed9ff";
export const managedDirectSpec={
	groups: directFinRoutes
	, verifier: managedDirectVerifier
	, workflow: "candidate-managed-direct-fin.yml"
	, tag: "ci/vo1224-managed-direct-fin/"
	, title: "Install both direct Fin Maven and NuGet builds in three managed languages"
	, start: "clean managed build and installed Fin callers"
	, finish: "Verified managed Fin routes: "
	, steps: [
		"Check out the verifier and boundary clients"
		, "Check out the immutable candidate"
		, "Install pinned Lean and downstream managed tools"
		, "Run both clean builds and all relocated managed callers"
		, ...directFinRoutes.map(r=>"Retain "+r+" managed packages and both original installations")]
	, uploads: Object.fromEntries(directFinRoutes.map(r=>[r,["managed-direct-fin-"+r+"-"+corpusCandidate+"-",256]]))
};
/**
 * Read the managed direct Fin author inputs.
 *
 * @param group - Package group under review.
 * @param blob - Read a pinned file from the producer revision.
 */
function inputs(group,blob)
{
	for(const [h,v] of Object.entries(managedFinHosts))
	{
		assert.equal(sha256(blob(managedDirectVerifier,"tests/fixtures/candidate-direct-fin/bounds."+v.ext)),group.bounds[h]);
		const source=blob(corpusCandidate,"tests/"+(h==="dotnet"?"dotnet":"jvm")+"-fin.test.mjs").toString();
		const parts=source.split("const "+h+"FinConsumer = () => "+String.fromCharCode(96));assert.equal(parts.length,2);
		const end=parts[1].indexOf("\n"+String.fromCharCode(96)+";");assert.ok(end>0);assert.equal(sha256(parts[1].slice(0,end+1)),v.source);
	}
	checkManagedFinTools(group.tools);
}
/**
 * Inspect the managed Fin archives and generated JVM and CLR declarations.
 *
 * @param options - Managed Fin build receipt and published archives.
 * @param options.root - Root directory for this isolated replay.
 * @param options.receipt - Authenticated package receipt.
 * @param options.release - Release identity from the producer.
 * @param options.modelBytes - Original serialized binding model.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.artifacts - Published artifacts grouped by target.
 */
async function open({root,receipt,release,modelBytes,handoff,artifacts})
{
	const packages=await inspectManagedHandoff({root,receipt,identity: release,modelBytes,settings: managedFinSettings,artifact: "native-fin",namespace: "org/leanbridge/native_fin"});
	const jar=join(handoff,artifacts.maven.find(a=>a.path.endsWith(".jar")).path),jvm={};
	for(const path of Object.keys(packages.maven.api))
	{
		const facade=path.slice(0,-6).replaceAll("/",".");jvm[facade]=managedFinJvmSurface(facade,execFileSync("javap",["-J-XX:ActiveProcessorCount=1","-public","-s","-classpath",jar,facade],{encoding: "utf8",timeout: 30000}));
	}
	const reader=fileURLToPath(new URL("../fixtures/candidate-direct-fin-metadata/FinSurface.csproj",import.meta.url));
	const clr=checkFinClr(await readPackageMetadata(reader,"FinSurface",[join(handoff,artifacts.nuget[0].path)]),packages.nuget);
	return {packages,surfaces: {jvm,clr}};
}
/**
 * Bind the complete managed handoff to its source-free clients.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param origin - Verified producer and upload identities.
 * @param blob - Read a pinned file from the producer revision.
 */
export function replayManagedDirectRoute(root,route,origin,blob)
{
	return replayDirectFinHostRoute(root,route,origin,blob,{
		verifier: managedDirectVerifier
		, sources: managedFinSources
		, bounds: managedFinBounds
		, settings: managedFinSettings
		, trees: managedFinTrees
		, inputs
		, open
		, trial: (t,r,p,release,facts)=>managedDirectFinTrial(t,r,p,release,facts.packages)});
}
