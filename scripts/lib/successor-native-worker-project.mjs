/** @file Stage the original two-object C/C++ worker package, including its second, nominally distinct Dial. */
import assert from "node:assert/strict";
import {appendFile,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";

export const workerPins={
	c: {
		ordinary: "0c6ae10bba90a7c3fcde8d4190c7adc916079b455e626f52faf7c7be51e246db"
		, reviewed: "a7a247af0f84b81320a7ddab2e3c5c9f0648aa79816704142434a89d7a076f16"
		, peer: "6b5ddcdb25dd23abb5537bb23aa03561ba4b6063a61b663bd1a99f03846bf998"
		, binding: "34cf4c2f9a4674002e9ac6fa853ee316b86029c00a136985591d5e69deccb30c"
		, peerBinding: "42dd747a761aad75961161c3923b99a49fd9974bcaa40917fb332a8bdf80bb71"
		, review: "f7fe81afcfbaee4fd90e8d12cdc8e57cff0ad8f77111190c13b6c641ac257307"
		, caller: "9feb4507b4a5e28cc3996b32ad22735d923086f78aa41f3f71c3fe8f39cf68a6"
	}
	, cpp: {
		ordinary: "a0472111d126e6d68cf9de4085d8376139e1248d2ac250e547578b98107113c5"
		, reviewed: "91ce1d7e0930fe66409888e1fc81ea77f75e86aef48e58ed5c887e53f3f88669"
		, peer: "9444d01922f21385b6ace97807a343016ea3889889e98d52280ddb109d00f183"
		, binding: "32e7476618891e5ad9c60227976f89e766ca7d8c7d0a38474d2f847ac8de0b29"
		, peerBinding: "2f6e64687ebcc36f28e4d2a2d7f155a2795f4cba7f822e93ff832bc9d1e72812"
		, review: "066d9f0e40a4c179109676f5c3f11146dd4d3a918b44a212f21f3590cacce675"
		, caller: "e5ca4cbaa37b9c1cb478a0ba31259bf161122eeb414903c79a61b4eb94bb1f90"
	}
};
/**
 * Keep the original author settings and verify each route against the pre-existing published source-tree hash.
 *
 * @param project - Fresh author directory.
 * @param h - Native owner.
 * @param route - Ordinary Workshop, independently named Peer, or reviewed Workshop.
 * @param helpers - Original candidate's worker staging function and project inspector.
 * @param review - Exact reviewed source bytes, provided separately from the build.
 */
export async function prepareNativeWorkerAuthor(project,h,route,helpers,review)
{
	const pin=workerPins[h];assert.ok(pin&&["ordinary","peer","reviewed"].includes(route));
	const {cfg}=await helpers.prepareStaticWorkerProject(project,h),path=join(project,"lean-bridge.hosts.json"),ir=JSON.parse(await readFile(path));
	const dial=structuredClone(ir.types[0]),method=structuredClone(ir.declarations.find(d=>d.name==="read"));
	dial.name=dial.source.declaration="Dial";dial.id="host:meter.Dial";dial.resource.kindId="resource:meter.Dial";dial.host.identity="strong-canonical";
	method.id=dial.id+".read";method.owner=method.receiver.type.id=dial.id;method.overloadKey="Dial.read()";method.source.declaration="Dial.read";
	ir.types.push(dial);ir.declarations.push(method);await writeFile(path,canonicalJson(ir));
	const jobs=await readFile("tests/fixtures/static-host-workers/c-effects.lean.in","utf8");
	await appendFile(join(project,"Jobs.lean"),jobs.replace("LeanBridge.Host.C","LeanBridge.Host."+(h==="cpp"?"Cpp":"C")));
	const tasks=["handoff","signedEcho","largeResult","withBuffer","twice","prepareIO","lateIO","checkedRelay","dormant"].map(n=>"Jobs."+n);
	cfg.taskExports.push(...tasks);cfg.taskIOErrors.push("Jobs.handoff","Jobs.twice","Jobs.lateIO","Jobs.checkedRelay");
	cfg.exports.push(...tasks,"Jobs.finite","Jobs.broken");
	for(const [open,next,close] of [["finite","nextFinite","closeFinite"],["broken","nextBroken","closeBroken"]])cfg.asyncIterators.push({open: "Jobs."+open,next: "Jobs."+next,close: "Jobs."+close});
	if(route==="peer")
	{
		const lake=join(project,"lakefile.toml");await writeFile(lake,(await readFile(lake,"utf8")).replace('"workshop"','"peer"'));cfg.targets[h].name="peer";
	}
	if(route==="reviewed")
	{assert.equal(sha256(review),pin.review);await writeFile(join(project,"workshop.binding-ir.json"),review,{flag: "wx"});delete cfg.exports;}
	await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(cfg));
	const inventory=await helpers.inspectLeanProject(project);assert.equal(inventory.sourceTreeSha256,pin[route]);return inventory;
}
