/** @file Tie nullable values and optional arguments to their distinct public npm contracts and Wasm binaries. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { verifyComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";
import { readClosedPackageTarGz } from "../../tests/helpers/closed-package-tar.mjs";
import { assertOptionalParameterIr,optionalParameterBinder } from "../../tests/helpers/optional-parameter-fixture.mjs";
import { dependentPackage,directDependentContract } from "./candidate-dependent-contract.mjs";
import {specializedPackage,specializedContract} from "./candidate-specialization.mjs";
import {finPackage,finContract} from "./candidate-npm-fin-callbacks.mjs";
import {checkJsFieldComparisons,inspectFieldPositions,npmFieldCallers} from "./candidate-npm-field-positions.mjs";
import {checkedNamedContracts} from "./successor-npm-checked-contract.mjs";
import {checkedCallbackContract} from "./candidate-npm-checked-positions.mjs";
import {nestedNamedSites,nestedPackage,nestedSuites} from "./successor-npm-nested-contract.mjs";
import {assertDirectProofErasureIr} from "../../tests/helpers/direct-proof-erasure-fixture.mjs";
import {corpusPackages} from "./candidate-npm-corpus.mjs";
import {structuralNpmArgument} from "./repaired-structural-npm.mjs";

export const npmContractProfiles=["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"];
export const npmContractSuites={
	"host-null": {name: "host-null-demo",test: "host-null-npm-installed.test.mjs",caller: "host-null-consumers/npm.mjs"}
	, "optional-parameter": {name: "optional-parameters",test: "optional-parameter-npm-installed.test.mjs",caller: "optional-parameter-consumers/javascript.mjs"}
};
export const nullTitle="installed npm HostNull preserves null and nested Option across all JavaScript/browser positions";
/**
 * Match the original single-route optional-parameter TAP without accepting another test.
 *
 * @param r - Candidate route name.
 */
export const optionalTitle=r=>"installed optional-parameter npm packages reproduce and relocate "+r;

/**
 * Require the nullable type, including its order relative to Option, at the
 * very exports and fields the public caller compares. A string search through
 * the IR as a whole would also match unrelated or unused types.
 *
 * @param ir - Shipped component interface.
 */
export function installedNullPositions(ir)
{
	const one=(xs,key)=>{const found=xs.filter(x=>x.id===key);assert.equal(found.length,1,key);return found[0];};
	const decl=k=>one(ir.declarations,"lean:HostNullDemo."+k),named=id=>({kind: "named",id});
	const u32={kind: "primitive",name: "uint32"},apply=(constructor,t)=>({kind: "apply",constructor,arguments: [t]});
	const nullable=t=>apply("host-null",t),opt=t=>apply("option",t),n=nullable(u32),outer=nullable(opt(u32)),inner=opt(n);
	const echo=(k,t)=>{const d=decl(k);assert.deepEqual(d.parameters.map(v=>v.type),[t]);assert.deepEqual(d.result.type,t);};
	echo("echo",n);echo("nullableOption",outer);echo("optionalNullable",inner);echo("echoPacket",named("lean:HostNullDemo.Packet"));
	const record=one(ir.types,"lean:HostNullDemo.Packet");assert.equal(record.kind,"record");assert.deepEqual(record.fields.map(v=>[v.name,v.type]),[["direct",n],["nullableOption",outer],["optionalNullable",inner]]);
	const d=decl("callHost"),fn=d.parameters[1];assert.equal(d.parameters.length,2);assert.deepEqual(d.parameters[0].type,n);assert.deepEqual(d.result.type,outer);assert.equal(fn.ownership,"borrow");
	const cb=one(ir.types,fn.type.id);assert.equal(cb.kind,"callback");assert.deepEqual(cb.callable.parameters.map(p=>p.type),[n]);assert.deepEqual(cb.callable.result.type,outer);
	const make=decl("makeClosure");assert.deepEqual(make.parameters.map(v=>v.type),[outer]);assert.deepEqual(make.result.type,fn.type);assert.equal(make.result.ownership,"lease");
	return ["parameter","result","field","callback-parameter","callback-result"];
}
/**
 * Bind the npm-specific frontend to the same language-independent nullable positions.
 *
 * @param ir - Installed public interface.
 * @param source - Original public JavaScript caller.
 */
export function checkInstalledNullPositions(ir,source)
{
	const positions=installedNullPositions(ir);
	for(const expr of ["api.echo(null) === null","api.echo(0xffffffff) === 0xffffffff","equal(api.echoPacket(packet), packet","check(value === null,","check(value === 42,","return null; }) === null","rejects(() => api.callHost(null, () => undefined))","rejects(() => api.optionalNullable(value))","check(reads === 0,","rejects(() => closure(null))"])
		assert.ok(source.includes(expr),"Missing executed HostNull witness: "+expr);
	return positions;
}

/**
 * Read and authenticate the original archives, not just the producer's JSON.
 * Return the actual byte identities of the component, shared runtime and declarations.
 *
 * @param dir - Fresh, single-route handoff extracted from the producer upload.
 * @param suite - The public contract to select.
 * @param caller - Pinned JS source; must be matched to the original execution separately.
 * @param route - Public authoring route in the original run.
 */
export async function npmContractArchive(dir,suite,caller,route)
{
	const field=Object.hasOwn(npmFieldCallers,suite),callback=Object.hasOwn(checkedNamedContracts,suite);
	const nested=nestedSuites.includes(suite),corpus=Object.hasOwn(corpusPackages,suite);
	const name=suite==="structural-subtype"?"structuralsubtypes":corpus?corpusPackages[suite][0]:suite==="direct-proof"?"direct-proof-erasure":nested?nestedPackage:callback?checkedNamedContracts[suite][0]:field?suite:suite==="fin-callbacks"?finPackage:suite==="direct-dependent" ? dependentPackage : suite==="specializations"?specializedPackage:npmContractSuites[suite].name,path=join(dir,"component-package-receipt.json"),checked=await verifyComponentPackageReceipt({receiptPath: path});
	const receipt=JSON.parse(await readFile(path));assert.equal(checked.package,name+"@1.0.0");
	const read=async p=>readClosedPackageTarGz(await readFile(join(dir,receipt[p].archive)),{root: "package",maxInput: 16<<20,maxBytes: 64<<20});
	const app=await read("package"),rt=await read("runtime");
	const json=(m,p)=>JSON.parse(m.get(p)),meta=json(app,"package.json"),runtime=json(rt,"package.json");
	assert.equal(meta.name,name);assert.equal(meta.version,"1.0.0");assert.equal(runtime.name,"@lean-bridge/runtime");assert.equal(receipt.runtime.package,runtime.name+"@"+runtime.version);
	assert.deepEqual(meta.dependencies,{[runtime.name]: runtime.version});
	for(const p of [meta,runtime]) for(const k of ["preinstall","install","postinstall"]) assert.equal(p.scripts?.[k],undefined);
	const ir=json(app,"metadata/binding-ir.json"),provenance=json(app,"metadata/provenance.json");
	assert.equal(hashBindingIr(ir),receipt.bindingIrSha256);assert.equal(meta.leanBridge.bindingIrSha256,receipt.bindingIrSha256);
	assert.equal(sha256(app.get("metadata/provenance.json")),receipt.provenanceSha256);
	assert.equal(provenance.sourceTreeSha256,receipt.source.treeSha256);assert.equal(provenance.compiler.commit,"f3b06c705e6c85f5314019d5d3baab0fec5b580c");
	assert.equal(meta.leanBridge.componentIdentitySha256,receipt.componentIdentitySha256);
	const wasm=m=>[...m.keys()].filter(f=>f.endsWith(".wasm"));
	assert.deepEqual(wasm(rt),["internal/main.wasm"]);const parts=wasm(app);assert.equal(parts.length,1);assert.match(parts[0],/^internal\/wasm\/.+\.so\.wasm$/u);
	for(const b of [rt.get("internal/main.wasm"),app.get(parts[0])]) assert.deepEqual(b.subarray(0,4),Buffer.from([0,97,115,109]));
	assert.ok(runtime.version.endsWith(runtime.leanBridge.runtimeIdentity));assert.match(runtime.leanBridge.runtimeIdentity,/^[a-f0-9]{64}$/u);
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));
	if(field)checkJsFieldComparisons(suite,caller);
	const positions=suite==="structural-subtype"?["parameter"]:corpus?[]:nested?nestedNamedSites(suite,route,ir):callback?checkedCallbackContract(suite,ir).positions:field?inspectFieldPositions(suite,ir):suite==="fin-callbacks" ? finContract(ir,app.get("index.d.ts").toString()).positions : suite==="host-null" ? checkInstalledNullPositions(ir,caller) : suite==="direct-proof"?["parameter","signature"]:["signature"];
	if(suite==="direct-proof")
	{
		assert.equal(ir.declarations.length,1);assertDirectProofErasureIr(ir,"DirectProofErasure",[route==="ordinary-source"?"arg0":"value"]);
		assert.equal(sha256(caller),"c58379dadc7744f6736b4fad9492af2855136993e553960de661544463cbf4b9");
	}
	if(suite==="direct-dependent") directDependentContract(ir,app.get("index.mjs").toString(),app.get("index.d.ts").toString());
	if(suite==="structural-subtype")
	{
		structuralNpmArgument(ir);assert.equal(sha256(caller),"b3cb460391e0b65f23a6b59b73beacd9643e33821345ffd730d82d7050c9c632");
		assert.ok(caller.includes("check(api.scalar(huge) === huge"));assert.ok(caller.includes('refused(() => api.scalar(0n), "scalar zero")'));
	}
	if(suite==="specializations") specializedContract(ir,app.get("index.d.ts").toString());
	if(suite==="optional-parameter")
	{
		assertOptionalParameterIr(ir,[optionalParameterBinder(route==="ordinary-source" ? "ordinary" : "reviewed")]);
		for(const expr of ["api.word() === 7","api.word(11) === 11","api.present(none).tag === \"none\"","api.unitValue(undefined) === undefined","refused(() => api.unitValue(null)","api.maybe().tag === \"none\""]) assert.ok(caller.includes(expr),expr);
	}
	return {positions,receipt: checked.receiptSha256,component: receipt.package.sha256,runtime: receipt.runtime.sha256,binding: receipt.bindingIrSha256,sourceTree: receipt.source.treeSha256,ir: sha256(app.get("metadata/binding-ir.json")),declarations: sha256(app.get("index.d.ts")),wasm: sha256(app.get(parts[0])),core: sha256(rt.get("internal/main.wasm")),runtimeIdentity: runtime.leanBridge.runtimeIdentity};
}
