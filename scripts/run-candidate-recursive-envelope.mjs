/** @file Run the native recursive record-field contract through actual offline NuGet and Composer installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {join,resolve} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {checkEnvelope,configureEnvelope,envelopeCaller,envelopeHosts,envelopeInputs,envelopeModel,envelopeObserved,envelopePair,envelopePins,envelopeTargets} from "./lib/candidate-recursive-envelope.mjs";

import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
const [checkout,dest,...rest]=process.argv.slice(2),product=managedSignatureRevision(rest);assert.ok(checkout&&dest);
if(dest!=="--preflight")
{
	assert.equal(process.env.GITHUB_ACTIONS,"true");const workspace=process.env.GITHUB_WORKSPACE;
	assert.equal(await realpath(checkout),await realpath(join(workspace,"candidate")));assert.equal(resolve(dest),join(workspace,"recursive-envelope"));
}
/**
 * Identify the toolchain used by the recursive envelope consumer.
 *
 * @param env - Isolated environment for the downstream build.
 */
async function tools(env)
{
	const dotnet=await realpath(env.LEAN_BRIDGE_DOTNET),sdk=execFileSync(dotnet,["--version"],{encoding: "utf8",timeout: 30000}).trim();
	assert.equal(sdk,"8.0.424");return {dotnet: sha256(await readFile(dotnet)),sdk,php: await composerTools(env)};
}
/**
 * Run the recursive envelope application for one host and author route.
 *
 * @param options - Inputs and settings for the selected operation.
 */
async function run(options)
{
	const {profile,route,bounds}=options,source=envelopeCaller(profile,options.source,route);
	const c=profile==="dotnet"?await runManagedSignatureClient({...options,source,checkResults: envelopePair}):await runComposerPair({...options,source});
	const observed=envelopeObserved(profile,c);assert.deepEqual(observed.callers,[sha256(source),sha256(bounds)]);
	assert.deepEqual(options.pkg.artifacts.map(a=>a.sha256),[observed.archive]);return c;
}
await runDirectFinHosts(checkout,dest,{
	product
	, captureTargets: ["nuget","php-native"]
	, name: "NuGet and Composer"
	, kind: "recursive Envelope.tree"
	, hosts: envelopeHosts
	, settings: envelopeTargets
	, reviewSha: envelopePins.review
	, trees: envelopePins.trees
	, sources: rest.length?envelopePins.repairedSources:envelopePins.sources
	, inputs: cwd=>envelopeInputs(cwd,product)
	, configure: configureEnvelope
	, checkDeclarations: checkEnvelope
	, checkModel: envelopeModel
	, tools
	, collectClientFailures: true
	, retainSecond: true
	, run
	, observed: envelopeObserved});
