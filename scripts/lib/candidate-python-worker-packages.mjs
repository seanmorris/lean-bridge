/** @file Read the nominal callback contract and both wheel identities from a verified Python release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {canonicalizeJsonValue} from "../../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";

export const pythonWorkerRoutes=["ordinary","reviewed","peer"];
const paths=[
	...["LICENSE","Workshop.lean","Workshop/Internal.lean","lakefile.toml","lean-bridge.exports.json","lean-bridge.hosts.json","lean-toolchain"].map(n=>"tests/fixtures/python-host-meter/"+n)
	, ...["Peer.lean","Strong.lean","Workers.lean","consumer.py","peers.py"].map(n=>"tests/fixtures/python-host-tasks/"+n)
	, ...["python-budget-contract","python-host-task-project","python-worker-installed"].map(n=>"tests/helpers/"+n+".mjs")
].sort();
const one=v=>{assert.equal(v.length,1);return v[0];};
const signatures=[
	["Workshop.readLevel","read_level","IO","value",null,["error:IO.Error","error:PythonHostException"]]
	, ["Workers.relay","relay","BaseIO","promise","Task",["error:TaskIO.Error","error:PythonCallbackException"]]
	, ["Workers.outcome","outcome","pure","promise","Task",[]]
	, ["Workers.reject","reject","EIO","promise","Task",["error:EIO.Workers.reject"]]
	, ["Workers.openCursor","open_cursor","BaseIO","async-iterator",null,["error:AsyncStep.Workers.openCursor"]]
	, ["Workers.openErrorCursor","open_error_cursor","BaseIO","async-iterator",null,["error:AsyncStep.Workers.openErrorCursor"]]
];
/** The four top-level object slots and exact methods—not the Box inside a record. */
export const expectedPythonWorkerSites=()=>({signatures: structuredClone(signatures),slots: Array(4).fill("host:meter.Box"),callback: "bridge:Retained_host3_Box_to_host3_Box"});
/**
 * Verify all authoring projects, the immutable package builder and both installed client sources.
 *
 * @param read - Reader pinned to the candidate commit.
 */
export async function pythonWorkerInputs(read)
{
	const inputs={};for(const p of paths)inputs[p]=sha256(await read(p));
	assert.equal(sha256(paths.map(p=>p+"\0"+inputs[p]+"\n").join("")),"f478fd61bb0c28f0a561daa48ec42d26bf8068070f86674fb9d7aa4896f29c44");
	return inputs;
}
/**
 * Verify direct host-object arguments/replies, declared errors, tasks and both cursor protocols.
 *
 * @param ir - Binding IR inside the exact installed component wheel.
 */
export function pythonWorkerSites(ir)
{
	const decl=n=>one(ir.declarations.filter(d=>d.id==="lean:"+n)),type=n=>one(ir.types.filter(t=>t.id===n));
	const box="host:meter.Box",ref={kind: "named",id: box},kind=type(box);
	assert.deepEqual([kind.kind,kind.host],["resource",{dynamic: false,identity: "weak-canonical",targets: ["python"]}]);
	const lease=site=>{
		assert.deepEqual([site.type,site.ownership,site.lifetime],[ref,"lease",{anchor: null,scope: "explicit"}]);return site.type.id;
	};
	const found=signatures.map(([n,name,effect,mode,delivery,errors])=>{
		const d=decl(n),x=d.source.extensions;assert.equal(d.source.producer,"lean");
		assert.deepEqual([d.name,x["lean-lang.org/effect"],d.resultMode,x["lean-lang.org/delivery"]??null,d.failure],
			[name,effect,mode,delivery,{errors,mode: errors.length?"declared":"none",unexpected: "poison-runtime"}]);
		return [n,name,effect,mode,delivery,errors];
	});
	const relay=decl("Workers.relay");assert.equal(relay.parameters.length,2);
	const id=relay.parameters[1].type.id;assert.equal(id,"bridge:Retained_host3_Box_to_host3_Box");
	const c=type(id);assert.equal(c.kind,"callback");assert.equal(c.callable.parameters.length,1);assert.equal(c.callable.resultMode,"value");
	const slots=[relay.parameters[0],relay.result,c.callable.parameters[0],c.callable.result].map(lease);
	const result=decl("Workers.outcome").result.type;assert.deepEqual(result,{kind: "apply",constructor: "result",arguments: [{kind: "primitive",name: "uint32"},ref]});
	lease(decl("Workers.reject").source.extensions["lean-bridge.dev/error-payload-site"]);
	for(const [open,next,close] of [["openCursor","pull","close"],["openErrorCursor","pullIO","closeIO"]])
	{
		const x=decl("Workers."+open).source.extensions;
		assert.deepEqual(x["lean-bridge.dev/pull-protocol"],{open: "Workers."+open,next: "Workers."+next,close: "Workers."+close});
		if(open==="openCursor")lease(x["lean-bridge.dev/step-error-payload-site"]);
		else assert.equal(x["lean-bridge.dev/step-failure"],"IO.Error");
	}
	return {signatures: found,slots,callback: id};
}
/**
 * Bind the ABI tag, runtime requirement, compiled binary and source to the actual wheel bytes.
 *
 * @param dir - A package-set handoff with both exact archives.
 * @param floor - CPython wheel ABI without punctuation.
 * @param route - Ordinary, reviewed or the independent peer.
 * @param inputs - Source hashes pinned by pythonWorkerInputs.
 */
export async function readPythonWorkerPackage(dir,floor,route,inputs)
{
	assert.ok(["311","312"].includes(floor)&&pythonWorkerRoutes.includes(route));const peer=route==="peer";
	const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const profile=one(receipt.profiles);assert.equal(profile.id,"native-python-task-v1");assert.equal(result.archives,2);
	const [runtime,component]=["runtime","component"].map(role=>one(receipt.packages.filter(p=>p.role===role)));
	assert.equal(receipt.packages.length,2);
	for(const p of [runtime,component])assert.deepEqual([p.target,p.ecosystem,p.profile,p.runtimeIdentity],["pypi","pypi",profile.id,profile.runtimeIdentity]);
	assert.equal(runtime.name,"lean-bridge-host-runtime");assert.deepEqual(runtime.requires,[]);assert.equal(runtime.runtimeDelivery,"provided");
	assert.deepEqual([component.runtimeDelivery,component.requires],["dependency",[{ecosystem: "pypi",name: runtime.name,version: runtime.version}]]);
	const name=peer?"lean-meter-peer":"lean-meter",mod=name.replaceAll("-","_"),tag="cp"+floor+"-cp"+floor+"-linux_x86_64";
	assert.deepEqual([component.name,component.version],[name,"2.0.1"]);
	const wheel=one(component.artifacts),broker=one(runtime.artifacts);
	assert.equal(wheel.path,"archives/"+mod+"-2.0.1-"+tag+".whl");
	assert.equal(broker.path,"archives/lean_bridge_host_runtime-"+runtime.version+"-py3-none-linux_x86_64.whl");
	const member=p=>execFileSync("unzip",["-p",join(dir,wheel.path),p],{maxBuffer: 4<<20});
	const metadata=member(mod+"-2.0.1.dist-info/METADATA").toString().split("\n");
	assert.deepEqual(metadata.filter(x=>x.startsWith("Requires-Dist: ")),["Requires-Dist: lean-bridge-host-runtime (=="+runtime.version+")"]);
	const raw=member(mod+"/binding-ir.json"),ir=JSON.parse(raw),elab=member(mod+"/elaboration.json"),e=JSON.parse(elab);
	assert.equal(raw.toString(),canonicalJson(ir));assert.equal(elab.toString(),canonicalJson(e));
	assert.equal(sha256(canonicalizeJsonValue(ir)),profile.bindingIrSha256);
	const manifest=member(mod+"/host-component.json"),m=JSON.parse(manifest),binary="_native.cpython-"+floor+"-x86_64-linux-gnu.so";
	assert.deepEqual([m.schemaVersion,m.binary,m.tag,m.bindingIrSha256,m.runtimeIdentity,m.runtimePackageVersion],
		[1,binary,tag,profile.bindingIrSha256,profile.runtimeIdentity,runtime.version]);
	const elf=member(mod+"/"+binary);assert.deepEqual([...elf.subarray(0,6)],[127,69,76,70,2,1]);assert.equal(sha256(elf),m.binarySha256);
	assert.deepEqual([e.sourceTreeSha256,e.reviewedSourceSha256,e.selection.pythonTaskObjects,e.selection.pythonTaskCallbacks],
		[receipt.source.treeSha256,route==="reviewed"?sha256(raw):null,true,true]);
	const sourceModules=["Workshop.Internal","Workshop",...peer?["Peer","Strong"]:["Workers"]];
	assert.deepEqual(m.sourceIdentity,sourceModules.map(n=>({module: n,sha256: inputs["tests/fixtures/python-host-"+(n.startsWith("Workshop")?"meter/":"tasks/")+n.replaceAll(".","/")+".lean"]})));
	const sites=peer?null:pythonWorkerSites(ir);if(peer)for(const n of ["Peer.exchange","Strong.pinned"])one(ir.declarations.filter(v=>v.id==="lean:"+n));
	const identities={manifest: sha256(manifest),binary: m.binarySha256,identity: m.componentIdentity,publicIr: sha256(raw),elaboration: sha256(elab),compiler: e.compilerSha256};
	return {receipt: result.receiptSha256,source: receipt.source.treeSha256,binding: profile.bindingIrSha256,runtime: profile.runtimeIdentity,runtimeVersion: runtime.version,broker,wheel,tag,...identities,sites};
}
