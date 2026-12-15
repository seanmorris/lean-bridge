/** @file Original Lean fixture and independently authored application callbacks, never substitutes for installed evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview,optionReplyContract} from "./candidate-fin-option-replies.mjs";

export const replyHosts={java: {target: "maven",ext: "java"},kotlin: {target: "maven",ext: "kt"},dotnet: {target: "nuget",ext: "cs"},"php-native": {target: "php-native",ext: "php"}};
export const replyTargets={maven: {name: "org.leanbridge:finreplies",version: "1.0.0"},nuget: {name: "LeanBridge.Finreplies",version: "1.0.0"},"php-native": {name: "lean-bridge/finreplies",version: "1.0.0"}};
export const replyPins={
	review: "db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9"
	, sources: "3e3c45b7b937efdf062ca50347ce097027243cee0b25a03f16957abccb0fd4d1"
	, trees: {"ordinary-source": "d105d9986a31052f0f372f2739860f6cc22a1cc0bd19b6396a3c45ade21f5770","reviewed-ir": "554e56191847f7765fe1e6d6264d9db0966a393c8a08a176e8042466d3a0f7df"}};
export const replyOutputs=["option-fin-valid:8\n","option-fin-bounds:6-refused:6-recovered:continuation-suppressed\n"];
const hash=x=>sha256(canonicalJson(x));

/**
 * Load source and client identities for managed callback replies.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function managedReplyInputs(cwd,product=corpusCandidate)
{
	const git=(...a)=>execFileSync("git",a,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const fixture=optionRepliesFixture,files=git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n");
	assert.deepEqual(files,["FinReplies.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"].map(f=>fixture+"/"+f));
	const sources={},client={},bounds={},review=optionRepliesReview();
	for(const p of [
		...files
		, ...["type-corpus-jvm-tools","jvm-maven-installed","fin-container-edge-closure","fin-container-edge-dotnet-closure","fin-container-edge-jvm-closure","fin-container-edge-php-closure","copied-fixture-install","reviewed-callback-fin-fixture"].map(s=>"tests/helpers/"+s+".mjs")

		, "tests/fixtures/jvm-sync-io/settings.xml"
		, "tests/fixtures/jvm-sync-io/prerequisites.xml"
		, ...product===workshopPackageProduct?["tests/helpers/pkg-config-arguments.mjs"]:[]]){
		const b=git("show","HEAD:"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);
		}
	assert.equal(hash(review),replyPins.review);const contract=optionReplyContract(review);assert.equal(contract.direction,"application-to-lean");
	for(const [h,{ext}] of Object.entries(replyHosts))for(const [k,result] of [["valid",client],["bounds",bounds]])
	{
		const name=k+"."+ext,b=await readFile(new URL("../../tests/fixtures/candidate-managed-option-fin/"+name,import.meta.url));
		sources["verifier:"+name]=sha256(b);result[h]=b;
	}
	return {sources,review,load,client,bounds};
}
/**
 * Stage managed callback reply exports for the selected author route.
 *
 * @param cwd - Working directory of the source checkout.
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 * @param targets - Package targets selected for this project.
 */
export async function configureManagedReplies(cwd,root,route,review,targets)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));await cp(join(cwd,optionRepliesFixture),root,{recursive: true,errorOnExist: true,force: false});
	const cfg={...optionRepliesConfig(route==="ordinary-source"?"ordinary":"reviewed"),targets};await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
	if(route==="reviewed-ir")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return cfg;
}
/**
 * Check public reply values and failures for a managed profile.
 *
 * @param profile - Selected host and toolchain profile.
 * @param outputs - Results produced by the installed applications.
 */
export function checkManagedReplyResults(profile,outputs)
{
	assert.ok(Object.hasOwn(replyHosts,profile));assert.deepEqual(outputs,replyOutputs.map(s=>[s,s]));return 14;
}
/**
 * Extract the installed callback reply observations.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function managedReplyObserved(profile,client)
{
	assert.deepEqual(client.observations.map(o=>o.id),["original","boundary"]);
	const php=profile==="php-native",outputs=client.observations.map((o,i)=>{
		if(!php)return [o.original,o.relocated];
		const want={weak: replyOutputs[i],strict: replyOutputs[i]};assert.deepEqual([o.cold,o.relocated],[want,want]);return [o.cold.weak,o.relocated.weak];
	});
	assert.equal(client.checks,checkManagedReplyResults(profile,outputs));return {archive: client.archive,checks: client.checks,outputs};
}
