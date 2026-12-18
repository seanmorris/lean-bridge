/** @file Build in hosted CI only; run each host's cold and relocated public applications independently. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {realpath} from "node:fs/promises";
import {join,resolve} from "node:path";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {runManagedSignatureClient} from "./lib/candidate-managed-specialization-clients.mjs";
import {optionReplyContract} from "./lib/candidate-fin-option-replies.mjs";
import {replyHosts,replyTargets,replyPins,managedReplyInputs,configureManagedReplies,checkManagedReplyResults,managedReplyObserved} from "./lib/candidate-managed-option-fin.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";
import {originalOptionReplies,optionRepairSources,checkReplyInputs,checkBuiltOptionReplies} from "./lib/repaired-managed-option-fin.mjs";

const [checkout,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&dest);const product=managedSignatureRevision(rest),repair=rest.length===1,old=repair?await originalOptionReplies():null;
if(dest!=="--preflight")
{
	assert.equal(process.env.GITHUB_ACTIONS,"true");const workspace=process.env.GITHUB_WORKSPACE;
	assert.equal(await realpath(checkout),await realpath(join(workspace,"candidate")));assert.equal(resolve(dest),join(workspace,"managed-option-fin"));
}
const tools=async env=>{
	const read=(p,args)=>execFileSync(p,args,{encoding: "utf8",timeout: 30000}).trim();
	const java=read(env.LEAN_BRIDGE_JAVA,["--version"]),javac=read(env.LEAN_BRIDGE_JAVAC,["--version"]),dotnet=read(env.LEAN_BRIDGE_DOTNET,["--version"]);
	assert.match(java,/22\.0\.2/u);assert.match(javac,/22\.0\.2/u);assert.equal(dotnet,"8.0.424");return {java,javac,dotnet,...await composerTools(env)};
};
await runDirectFinHosts(checkout,dest,{
	name: "managed-option-fin"
	, kind: "host-produced optional Fin"
	, hosts: replyHosts
	, settings: replyTargets
	, tools
	, product
	, captureTargets: ["maven","nuget","php-native"]
	, reviewSha: replyPins.review
	, trees: replyPins.trees
	, sources: repair?optionRepairSources:replyPins.sources
	, inputs: async cwd=>{const s=await managedReplyInputs(cwd,product);if(repair)checkReplyInputs(old,s.sources);return s;}
	, configure: configureManagedReplies
	, checkDeclarations: optionReplyContract
	, checkModel: model=>optionReplyContract(model.bindingIr)
	, retainSecond: true
	, collectClientFailures: true
	, run: async o=>o.profile==="php-native"?{...await runComposerPair(o),checks: 14}:runManagedSignatureClient({...o,checkResults: checkManagedReplyResults})
	, observed: managedReplyObserved});
if(repair&&dest!=="--preflight")
{await checkBuiltOptionReplies(resolve(dest),old);console.log("Repaired optional Fin SDKs match both historical routes and four original callers");}
