/** @file Inspect the files retained by the original wheel, gem and crate erased-proof clients. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./relocated-build-facts.mjs";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {directProofErasureNativeRecordNames} from "../../tests/helpers/direct-proof-erasure-packages.mjs";
import {checkDirectProofErasureLanguageRecords} from "../../tests/helpers/direct-proof-erasure-language-report.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";
export const languageProofTest="769b9b4ad43640af3c3f451e0d89129e1680834b94e17b62a5cd5dcb0858da85";
export const languageProofClients={
	python: {
		ext: "py"
		, target: "pypi"
		, caller: "a96a793038794bedc6fb9727f95081894b17177643fdea51a75c17aad65d30b9"
		, ordinary: "04e698a02309e097cfa464991938643291c5a3855feeb245224ca4874d1fb5b2"
		, reviewed: "6150d029b08a5fd92541bef2cca3d8cbc99abcf54779d1fd26bd104caa1db546"
		, invalid: "from lean_directprooferasure import keep\nkeep(True, 0, True)\n"}
	, ruby: {
		ext: "rb"
		, target: "rubygems"
		, caller: "7d063f4f5bc0cd24006aa08b955bedfc8fc33aa612694f98f4283823fadaeb09"
		, ordinary: "4dd7d1aa2cac56ef735600de14ce3c29de681a298df5b907a33402cb53d680e0"
		, reviewed: "648c74251496e17fe0afec0db0ee85faedd6be46511788c4cf9dc1b80739da58"
		, invalid: 'require "lean_bridge/directprooferasure"\nLeanBridge::Directprooferasure.keep(true, 0, true)\n'}
	, rust: {
		ext: "rs"
		, target: "cargo"
		, caller: "2e50e8d9209f86d0ecc3cb7fa020ed4a8007fe614e00832a106db67af76207d0"
		, ordinary: "e805022a82e21040387af69c5980225e0cb53de8a9f9eddf281b59d0c6ae04d3"
		, reviewed: "96dbb5cfc0656fa08e0d30e8f29e4243805f1d55b5241d6cfa48bc2bc49ac56a"
		, invalid: "fn main() { let _ = directprooferasure::keep(true, 0, true); }\n"}
};
/**
 * Construct the exact downstream proof test name for the selected profile and route.
 *
 * @param profile - Selected host and toolchain profile.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export const languageProofTitle=(profile,route)=>"installed direct proof-erasure "+profile+" package reproduces and relocates "+route;
/**
 * Compare two independently built proof packages and their public caller records.
 *
 * @param folder - Working directory for the trial.
 * @param profile - Selected host and toolchain profile.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param product - Immutable product revision under test.
 */
export async function inspectLanguageProofRoute(folder,profile,route,product)
{
	assert.ok(Object.hasOwn(languageProofClients,profile)&&["ordinary","reviewed"].includes(route));const client=languageProofClients[profile];
	const records=join(folder,"records"),read=p=>readFile(join(records,p)),tap=await readFile(join(folder,"run.tap"));
	checkCorpusTap(tap.toString(),languageProofTitle(profile,route));
	const summary=await checkDirectProofErasureLanguageRecords(read,{profile,route,producerCommit: product}),raw=await read("report.json"),report=JSON.parse(raw);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(records,"handoff/package-set-receipt.json")});
	assert.deepEqual(receipt,report.receipt);assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages;
	assert.deepEqual([pkg.target,pkg.role,pkg.requires,pkg.runtimeDelivery,receipt.source.treeSha256],[client.target,"component",[],"embedded",client[route]]);
	assert.equal(pkg.artifacts.length,1);const [a]=pkg.artifacts;
	const caller=profile+"/consumer."+client.ext,negative=profile+"/proof-argument-negative."+client.ext;
	const paths=["report.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256","handoff/"+a.path,caller,negative];
	assert.equal(sha256(await read(caller)),client.caller);assert.equal((await read(negative)).toString(),client.invalid);
	if(profile==="rust")paths.push("dependencies/rust-dependencies.tar.gz");
	assert.deepEqual((await readdir(join(folder,"captures"))).sort(),["0.json","1.json"]);
	const builds=[],roots=new Set();
	for(const i of [0,1])
	{
		const prefix="build-"+i+"/";paths.push(...[...directProofErasureNativeRecordNames,"package-set-receipt.json","configuration.json","DirectProofErasure.lean"].map(p=>prefix+p));
		const bytes=await readFile(join(folder,"captures",i+".json")),b=JSON.parse(bytes),s=report.builds[i],model=JSON.parse(await read(prefix+"model.json"));
		assert.equal(canonicalJson(b),bytes.toString());
		assert.deepEqual(b,{
			route
			, tree: client[route]
			, binding: s.bindingIrSha256
			, model: s.modelSha256
			, config: sha256(await read(prefix+"configuration.json"))
			, runtime: pkg.runtimeIdentity
			, receipt: result.receiptSha256
			, review: model.sourceIdentity.reviewedBindingIr?.sourceSha256??null
			, targets: [client.target]
			, cache: {policy: "off",directory: null}
			, archives: [a]
			, author: b.author
			, output: b.output});
		assert.deepEqual([s.packageSetReceiptSha256,s.archives],[b.receipt,{[a.path]: a.sha256}]);
		for(const v of [b.author,b.output])
		{assert.match(v,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(v));roots.add(v);}builds.push(b);
	}
	assert.deepEqual(relocatedBuildFacts(builds[0]),relocatedBuildFacts(builds[1]));
	assert.deepEqual(await nativeArtifactPaths(records),paths.sort());
	return {profile,route,summary,builds,report: sha256(raw),tap: sha256(tap),caller: client.caller,negative: sha256(client.invalid),dependencies: report.dependencies,observation: report.observation};
}
