/** @file Link a stock NuGet restore and its relocated execution to the exact packet build it consumed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const clrPacketControls = {
	aliases: "163e38058c5d00f38f27e1b1f3e95aed271c3a67a269c6db550060c30ccffc32"
	, variants: "a3dacb411d4eefded2b2eed91636bac862c81a09f18a792a8df4d1e804f53c59"
};
export const clrPacketRuntimeImage = "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";

/**
 * Check the installed package, public caller, native assets and both executions.
 *
 * @param suite - Alias or variant packet suite.
 * @param row - Independently authenticated compiler and installed caller row.
 * @param stock - Fresh application restore and execution record.
 */
export function checkStockClrInstall(suite,row,stock)
{
	assert.ok(Object.hasOwn(clrPacketControls,suite));
	const slug = suite === "aliases" ? "Aliases" : "Variants";
	const name = "Lean." + slug, assembly = "LeanBridge." + slug + ".dll";
	const lib = "lib/net8.0/" + assembly, facts = row.facts;
	assert.equal(row.archive.path,"archives/" + name + ".1.0.0.nupkg");
	assert.deepEqual(stock.resolved,{
		requested: {[name]: "[1.0.0, 1.0.0]"}
		, resolved: name + "/1.0.0"
		, archiveSha512: stock.resolved.archiveSha512
		, compile: lib,runtime: lib,feed: "prepared-only"
	});
	assert.match(stock.resolved.archiveSha512,/^[A-Za-z0-9+/]{86}==$/u);
	assert.deepEqual([stock.archive,stock.caller,stock.api,stock.receipt,stock.runtime],
		[row.archive.sha256,facts.caller,facts.assembly,facts.inner,row.runtime]);
	assert.deepEqual(stock.sdk,{version: facts.sdk,allowPrerelease: false,rollForward: "disable"});
	assert.equal(stock.image,clrPacketRuntimeImage);
	assert.equal(stock.version,facts.runtime);
	assert.deepEqual(stock.native,facts.packet.native);
	for(const [path,identity] of Object.entries(stock.native))
		assert.deepEqual(stock.deployment[path],identity,path);
	assert.equal(stock.deployment[assembly].sha256,facts.assembly);
	assert.equal(stock.deployed,sha256(canonicalJson(stock.deployment)));
	assert.deepEqual(facts.packet.launches.map(({code,stdout,stderr}) => [code,stdout,stderr]),[
		[0,stock.first,""],[0,stock.relocated,""]
	]);
}
