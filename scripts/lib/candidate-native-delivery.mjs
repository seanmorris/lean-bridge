/** @file Verify exact Pulse archive pairs without treating historic installed results as candidate receipts. */
import assert from "node:assert/strict";
import { readFile,readdir } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";

export const nativeDeliveryTests = {
	c: {
		build: "ordinary and reviewed C task archives run a nonblocking installed consumer after relocation"
		, replay: "original C task archives replay without their producer or a Lean build"
	}
	, cpp: {
		build: "ordinary and reviewed C++20 archives run installed futures, streams and cancellation"
		, replay: "retained C++ release receipts replay without building Lean"
	}
};

/**
 * Verify the two author routes against the archived packages, candidate sources and original consumer.
 *
 * @param folder - One clean build and its two terminal TAP files.
 * @param host - C or C++ package target.
 * @param original - Read an exact fixture from the pinned candidate.
 */
export async function checkNativeDeliveryBuild(folder,host,original)
{
	const tests = nativeDeliveryTests[host]; assert.ok(tests);
	for(const phase of ["build","replay"]) checkCorpusTap(await readFile(join(folder,phase+".tap"),"utf8"),tests[phase]);
	const results = [], load = async path=>JSON.parse(await readFile(path));
	for(const route of ["ordinary","reviewed"])
	{
		const dir = join(folder,route), source = join(dir,"source");
		const {receipt,result} = await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
		assert.deepEqual(result.profiles,["native-"+host+"-task-v1"]);
		assert.equal(result.archives,1);
		const [pkg] = receipt.packages, [artifact] = pkg.artifacts, [profile] = receipt.profiles;
		assert.deepEqual([pkg.target,pkg.ecosystem,pkg.role,pkg.name,pkg.version,pkg.runtimeDelivery],[host,host,"component","pulse","1.0.0","embedded"]);
		assert.equal(artifact.path,"archives/pulse-1.0.0-"+host+".tar.gz");
		const a = await load(join(dir,"acceptance.json")), provenance = await load(join(dir,"host-export-evidence.json"));
		const api = await load(join(dir,"binding-ir.json")), digest = hashBindingIr(api);
		assert.equal(api.declarations.find(d=>d.name==="series")?.resultMode,"async-iterator");
		assert.deepEqual(a.archive,artifact); assert.equal(a.route,route); assert.equal(a.result,"passed");
		assert.equal(a.bindingIrSha256,digest); assert.equal(profile.bindingIrSha256,digest);
		assert.equal(a.runtimeIdentity,pkg.runtimeIdentity); assert.match(a.componentIdentity,/^[a-f0-9]{64}$/u);
		assert.deepEqual(a.installedUsing,["pkg-config","CMake"]); assert.ok(a.compiler && a.cmake);
		assert.equal(provenance.sourceTreeSha256,receipt.source.treeSha256);
		if(host==="cpp")
		{
			assert.equal(a.packageSetReceiptSha256,result.receiptSha256);
			assert.equal(a.sourceTreeSha256,receipt.source.treeSha256);
		}
		const conf = JSON.parse(original("c-lean-tasks/lean-bridge.exports.json"));
		if(host==="cpp") conf.targets.cpp = {name: "pulse",version: "1.0.0"};
		assert.deepEqual(await load(join(source,"lean-bridge.exports.json")),conf);
		const inputs = ["Pulse.lean","lakefile.toml","lean-toolchain"];
		for(const file of inputs) assert.deepEqual(await readFile(join(source,file)),original("c-lean-tasks/"+file));
		const reviewed = route==="reviewed";
		assert.deepEqual((await readdir(source)).sort(),[...inputs,"lean-bridge.exports.json",...reviewed ? ["pulse.binding-ir.json"] : []].sort());
		if(reviewed)
		{
			assert.equal(digest,results[0].bindingIrSha256);
			assert.deepEqual(await load(join(source,"pulse.binding-ir.json")),api);
		}
		assert.equal(provenance.reviewedSourceSha256,reviewed ? sha256(canonicalJson(api)) : null);
		for(const file of ["consumer."+host,"CMakeLists.txt"])
			assert.deepEqual(await readFile(join(dir,file)),original(host+"-lean-tasks/"+file));
		assert.equal(a.consumerSha256,sha256(original(host+"-lean-tasks/consumer."+host)));
		results.push({
			route,profile: profile.id,archive: artifact
			, receiptSha256: result.receiptSha256
			, sourceTreeSha256: receipt.source.treeSha256,bindingIrSha256: digest
			, runtimeIdentity: pkg.runtimeIdentity,componentIdentity: a.componentIdentity
			, consumerSha256: a.consumerSha256,compiler: a.compiler,cmake: a.cmake
		});
	}
	return results;
}

/**
 * Both clean builds must agree within a route; the two hosts share the same public IR and runtime,
 * not the same target-specific archive. Behavior is checked by their respective installed callers.
 *
 * @param builds - Independently verified per-host/per-build rows.
 */
export function compareNativeDelivery(builds)
{
	const result = {};
	for(const host of Object.keys(nativeDeliveryTests))
	{
		const pair = builds[host]; assert.ok(pair?.first && pair.second,"Missing build for "+host);
		assert.deepEqual(pair.first.map(r=>r.route),["ordinary","reviewed"]);
		assert.deepEqual(pair.second,pair.first,"Relocated builds differ for "+host);
		result[host] = pair.first;
	}
	for(const [i,row] of result.c.entries()) for(const key of ["bindingIrSha256","runtimeIdentity"])
		assert.equal(row[key],result.cpp[i][key],"Different "+key+" across hosts");
	return result;
}
