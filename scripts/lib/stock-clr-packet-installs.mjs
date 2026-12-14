/** @file Link a stock NuGet restore and its relocated execution to the exact packet build it consumed. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const clrPacketControls = {
	aliases: "163e38058c5d00f38f27e1b1f3e95aed271c3a67a269c6db550060c30ccffc32"
	, variants: "a3dacb411d4eefded2b2eed91636bac862c81a09f18a792a8df4d1e804f53c59"
};
export const clrPacketRuntimeImage = "sha256:a6f988fdb1c1e546579f3a8166b7cb5c664c7c1e67f43b82fe888d427ad3d3c6";
export const clrRepairOrigin = {
	run: 49191480131,job: 151327468074
	, verifier: "6c1f44f1d2193d1daf921fc03d1bbf9f39962ed2"
};
const uploads = {
	aliases: {
		id: 16708369122,bytes: 206933118
		, digest: "sha256:bde7e94e7050b8dd9a8a83c5a210a44839a12bd42428e1f12d3f3392585ca802"
	}
	, variants: {
		id: 16708767403,bytes: 207017639
		, digest: "sha256:42d778ebe53e14afd40ca8ebb1ab15f464772d2645b020f61f0f03c3e02c20ad"
	}
};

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

/**
 * Map a repaired receipt to the exact installed fields; refuse historical controls and duplicates.
 *
 * @param control - Independently restored earlier package from the pinned control receipt.
 * @param repaired - Independently restored repaired package on both routes.
 * @param occupied - Already qualified cells.
 */
export function repairedClrPacketCases(control,repaired,occupied)
{
	const {suite} = control, routes = ["ordinary-source","reviewed-ir"];
	assert.ok(Object.hasOwn(clrPacketControls,suite));
	assert.equal(sha256(canonicalJson(control)),clrPacketControls[suite]);
	assert.equal(control.mode,"--control");assert.equal(control.product,corpusCandidate);
	assert.deepEqual([repaired.mode,repaired.scope,repaired.product,repaired.suite],
		["--repair",control.scope,workshopPackageProduct,suite]);
	assert.deepEqual(repaired.hosted,{run: clrRepairOrigin.run,job: clrRepairOrigin.job,attempt: 1});
	assert.equal(repaired.verifier,clrRepairOrigin.verifier);
	assert.deepEqual(repaired.upload,uploads[suite]);
	assert.equal(repaired.baseline,control.baseline);
	assert.equal(repaired.comparison,sha256(canonicalJson({
		candidate: repaired.product,verifier: repaired.verifier
		, results: {[suite]: repaired.rows},failures: []
	})));
	assert.deepEqual(repaired.rows.map(r=>r.path),routes);
	assert.deepEqual(Object.keys(repaired.stock).sort(),routes);
	const roots = new Set(), positions = [];
	for(const [i,r] of repaired.rows.entries())
	{
		const old = control.rows[i], {packet} = r.facts;
		assert.deepEqual([r.path,r.bindingIr,r.sourceTree],[old.path,old.bindingIr,old.sourceTree]);
		for(const key of ["caller","checks","negatives"])assert.deepEqual(r.facts[key],old.facts[key]);
		assert.deepEqual(packet.fields,old.facts.packet.fields);
		assert.deepEqual(packet.launches,old.facts.packet.launches);
		checkStockClrInstall(suite,old,control.stock[old.path]);
		checkStockClrInstall(suite,r,repaired.stock[r.path]);
		for(const pass of ["first","second"])
		{
			const c = repaired.captures[pass][i], raw = repaired.originals[pass].launches[r.path];
			assert.deepEqual([c.pass,c.product,c.route,c.targets,c.cache],[
				pass,repaired.product,r.path,["nuget"],{policy: "off",directory: null}
			]);
			assert.deepEqual([c.tree,c.binding,c.model,c.runtime,c.receipt,c.archives],
				[r.sourceTree,r.bindingIr,r.model,r.runtime,r.receipt,{nuget: [r.archive]}]);
			for(const id of [c.author,c.output])
			{
				assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id));roots.add(id);
			}
			assert.deepEqual([raw.route,raw.receipt,raw.launches,raw.sdkList,raw.runtime],[
				r.path,r.receipt,packet.launches,packet.sdkList,packet.runtimeHost
			]);
		}
		for(const f of packet.fields)positions.push(["dotnet",f.shape,r.path,f.position].join("/"));
	}
	const wants = suite === "aliases" ? ["alias"] : ["variant","list"];
	assert.deepEqual(positions.sort(),routes.flatMap(route=>wants.map(shape=>"dotnet/"+shape+"/"+route+"/field")).sort());
	for(const id of positions)assert.ok(!occupied.has(id),"already counted: "+id);
	return positions;
}

/**
 * Read both archived compiler/install pairs before returning any coverage.
 *
 * @param bytes - Read a named receipt from the repaired evidence directory.
 * @param occupied - Already qualified cells, which must not be counted twice.
 */
export async function installedStockClrPacketPositions(bytes,occupied)
{
	const result = [], seen = new Set(occupied);
	const digests = {
		aliases: "9837969c4b4ca8a23dc8177b513d0b484112893a0d8cca31cf5c1aafbbe128de"
		, variants: "28313b960bc9b94ab2deb3c5c3dc9c1776dc7ff594777e7b6211e22cdb197004"
	};
	for(const [suite,digest] of Object.entries(digests))
	{
		const file = "nuget-packets-"+suite+"-";
		const control = await bytes(file+"control.json"), installed = await bytes(file+"installs.json");
		assert.equal(sha256(control),clrPacketControls[suite],file+"control.json");
		assert.equal(sha256(installed),digest,file+"installs.json");
		const ids = repairedClrPacketCases(JSON.parse(control),JSON.parse(installed),seen);
		for(const id of ids)
		{
			seen.add(id);result.push(id);
		}
	}
	return result;
}
