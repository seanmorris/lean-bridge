/** @file Anchors and replay checks for the single runtime argument in the three installed managed proof APIs. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {checkDirectProofErasureManagedRecords,directProofErasureManagedGroups} from "../../tests/helpers/direct-proof-erasure-managed-report.mjs";
import {directProofErasureNativeRecordNames} from "../../tests/helpers/direct-proof-erasure-packages.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
export const managedProofTest="d40cb38f2d34a0b98a0f50ea7c940e749bba684c8b06100f072750aa0224ac52";
export const managedProofTrees={
	jvm: {ordinary: "2c28f0d5322f88804411841c1816fd95c3ad87eb33ac40b1e1989e018cccc9a6",reviewed: "8a30d6d36ae52c847ee03ea8c8b794c336881d6540e7c37118f66868757453b4"}
	, dotnet: {ordinary: "43bd810fba7130b7912bd10c55822ad6c21cac0903a80b233c37b97b411599ac",reviewed: "fb2cfa71208761442c16acdc150b249624839cafaf006132129d17b38e1c7104"}
};
export const managedProofCallers={java: ["java","a3a1d4310a0886b21571fb279c36a69e0a73989abe5c69c2e9a40ef0baf4bdef"],kotlin: ["kt","b316365add95b076c304ef50ab1187e2569bb2b7a46ce14944fdce90d2a44565"],dotnet: ["cs","bf6627ebf1cfb458a633e1fbef25f0639db9df822fa00feba77e282171990d16"]};
/**
 * Construct the expected managed proof test name in the retained TAP stream.
 *
 * @param group - Managed package family under review.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export const managedProofTitle=(group,route)=>"installed direct proof-erasure managed packages reproduce and relocate "+group+" "+route;
/**
 * Read the forbidden operations from the exact public test, not from its compiler diagnostic.
 *
 * @param test - Original test source containing the rejected operations.
 */
export function managedProofNegatives(test)
{
	assert.equal(sha256(test),managedProofTest);
	const section=test.toString().split("const negativeSource = profile => ({")[1].split("})[profile];")[0];
	const negatives=Object.fromEntries([...section.matchAll(/(dotnet|java|kotlin): \x60([^\x60]*)\x60/gu)].map(m=>[m[1],Buffer.from(m[2])]));
	assert.deepEqual(Object.keys(negatives).sort(),["dotnet","java","kotlin"]);return negatives;
}
/**
 * Inspect the compiler inputs and paired archives for a managed proof-erasure run.
 *
 * @param folder - Working directory for the trial.
 * @param group - Managed package family under review.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param product - Immutable product revision under test.
 */
export async function inspectManagedProofRoute(folder,group,route,product)
{
	const root=join(folder,"records"),read=p=>readFile(join(root,p)),tap=await readFile(join(folder,"run.tap"));
	checkCorpusTap(tap.toString(),managedProofTitle(group,route));
	const summary=await checkDirectProofErasureManagedRecords(read,{group,route,producerCommit: product});
	const raw=await read("report.json"),report=JSON.parse(raw);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
	assert.deepEqual(receipt,report.receipt);assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages,target=group==="jvm"?"maven":"nuget";
	assert.deepEqual([pkg.target,pkg.role,pkg.runtimeDelivery,pkg.requires],[target,"component","embedded",[]]);
	assert.deepEqual(pkg.artifacts.map(a=>a.path.split(".").at(-1)).sort(),group==="jvm"?["jar","pom"]:["nupkg"]);
	const paths=["report.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256",...pkg.artifacts.map(a=>"handoff/"+a.path)];
	const builds=[],roots=new Set();assert.deepEqual((await readdir(join(folder,"captures"))).sort(),["0.json","1.json"]);
	for(const i of [0,1])
	{
		const prefix="build-"+i+"/";paths.push(...[...directProofErasureNativeRecordNames,"package-set-receipt.json","configuration.json","DirectProofErasure.lean"].map(f=>prefix+f));
		const bytes=await readFile(join(folder,"captures",i+".json")),b=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(b));
		const s=report.builds[i],model=JSON.parse(await read(prefix+"model.json"));
		assert.deepEqual(b,{
			route
			, tree: managedProofTrees[group][route]
			, binding: s.bindingIrSha256
			, model: s.modelSha256
			, receipt: result.receiptSha256
			, runtime: pkg.runtimeIdentity
			, config: sha256(await read(prefix+"configuration.json"))
			, review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null
			, targets: [target]
			, cache: {policy: "off",directory: null}
			, author: b.author
			, output: b.output
			, archives: pkg.artifacts});
		assert.equal(s.packageSetReceiptSha256,b.receipt);assert.equal(receipt.source.treeSha256,b.tree);
		for(const id of [b.author,b.output])
		{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused managed proof build root");roots.add(id);}builds.push(b);
	}
	assert.deepEqual(relocatedBuildFacts(builds[0]),relocatedBuildFacts(builds[1]));
	for(const profile of directProofErasureManagedGroups[group])
	{
		const [ext,pin]=managedProofCallers[profile],caller=profile+"/consumer."+ext,negative=profile+"/proof-argument-negative."+ext;
		paths.push(caller,negative);assert.equal(sha256(await read(caller)),pin);
	}
	assert.deepEqual(await nativeArtifactPaths(root),paths.sort());return {group,route,summary,builds,report: sha256(raw),tap: sha256(tap)};
}
