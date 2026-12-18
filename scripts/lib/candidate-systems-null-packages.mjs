/** @file Read the real C, C++, Rust and WIT/WASI interfaces from authenticated system release archives. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {validateNativeElf} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";

export const systemsHostNull={
	c: {target: "c",ext: "c",checks: 38,api: "include/host_null_demo.h",kind: "lean-bridge-native-c-package"}
	, cpp: {target: "cpp",ext: "cpp",checks: 19,api: "include/host_null_demo.hpp",kind: "lean-bridge-native-c-package"}
	, rust: {target: "cargo",ext: "rs",checks: 17,api: "src/lib.rs",kind: "lean-bridge-ordinary-cargo-package"}
	, "wit-wasi": {target: "wit-wasi",ext: "c",checks: 51,api: "include/host_null_demo_wasmtime.h",kind: "lean-bridge-ordinary-wit-package"}
};
export const systemsPositions=["parameter","result","field","callback-parameter","callback-result"];
/**
 * The Cargo loader embeds native/linux-x64; the three C-family packages load their lib directory.
 * Authenticate the actual runtime and compiled component, not just an available library with a familiar name.
 *
 * @param profile - Exact installed profile.
 * @param files - Authenticated package file inventory.
 * @param component - Compiler receipt naming the component library.
 * @param adapter - Generated C adapter receipt.
 * @param runtime - Embedded runtime manifest.
 */
export function systemsNullLibraries(profile,files,component,adapter,runtime)
{
	assert.ok(Object.hasOwn(systemsHostNull,profile));const folder=profile==="rust"?"native/linux-x64/":"lib/";
	const libs=Object.keys(files).filter(s=>s.startsWith(folder) && /\.so(?:\.\d+)*$/u.test(s)).sort();
	assert.match(component.library,/^libcomponent_[0-9a-f]+\.so$/u);assert.equal(adapter.library,"libhost_null_demo.so");
	assert.ok(component.nativeLibrary && files[folder+component.library]);assert.deepEqual(files[folder+component.library],component.nativeLibrary);
	const required=new Set([folder+component.library,folder+adapter.library]);
	for(const [path,entry] of Object.entries(runtime.files).filter(([p])=>p.startsWith("lib/")))
	{
		const dest=folder+path.slice(4);assert.deepEqual(files[dest],entry);required.add(dest);
	}
	assert.ok(required.has(folder+"libleanshared.so") && required.has(folder+"liblean_bridge_native.so"));
	if(profile==="wit-wasi") for(const soname of ["libwasmtime.so","libhost_null_demo_wasmtime.so"]) required.add(folder+soname);
	assert.deepEqual(libs,[...required].sort());return libs;
}
/**
 * Check the closed archive and public binding before using any observed positive or negative result.
 *
 * @param dir - Original handoff directory.
 * @param pkg - Verified package-set entry.
 * @param profile - Actual consumer language.
 * @param expected - Independently reconstructed source and release identities.
 */
export async function readSystemsNullPackage(dir,pkg,profile,expected)
{
	const {target,api,kind}=systemsHostNull[profile],rust=profile==="rust",wit=profile==="wit-wasi",n="host-null-demo";
	assert.deepEqual([pkg.target,pkg.ecosystem,pkg.name,pkg.version,pkg.role,pkg.profile,pkg.runtimeDelivery,pkg.requires],[target,target,n,"1.0.0","component","native-library-v1","embedded",[]]);
	const root=n+"-1.0.0"+(rust?"":"-"+profile),name=root+(rust?".crate":".tar.gz");
	assert.equal(pkg.artifacts.length,1);const [a]=pkg.artifacts;assert.equal(a.path,"archives/"+name);
	const raw=await readFile(join(dir,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);
	const files=openTar(raw,root),base=rust?"lean-bridge/":"share/lean-bridge/",receipt=rust?base+"package-receipt.json":"lean-bridge-package.json";
	const bytes=p=>{assert.ok(files.has(p),p);return files.get(p);},inner=bytes(receipt),m=JSON.parse(inner);
	assert.equal(inner.toString(),canonicalJson(m));assert.deepEqual([m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion],[kind,target,n,"1.0.0","2.38"]);
	const paths=[...files.keys()].sort();assert.deepEqual(paths,[...Object.keys(m.files),receipt].sort());
	for(const [p,item] of Object.entries(m.files))
	{const b=bytes(p);assert.deepEqual(item,{bytes: b.length,sha256: sha256(b)},p);}
	const model=bytes(base+"component/model.json"),{bindingIr,sourceIdentity}=JSON.parse(model),ir=JSON.parse(bytes(base+"component/binding-ir.json"));
	assert.deepEqual(ir,bindingIr);assert.deepEqual(installedNullPositions(ir),systemsPositions);
	assert.deepEqual([sha256(model),hashBindingIr(ir),sourceIdentity.sourceTreeSha256],[expected.model,expected.binding,expected.tree]);
	assert.equal(sourceIdentity.reviewedBindingIr?.source??null,expected.review);assert.equal(m.bindingIrSha256,expected.binding);
	assert.equal(sha256(bytes(base+"runtime.json")),pkg.runtimeIdentity);assert.equal(m.runtimeIdentity,pkg.runtimeIdentity);
	const component=JSON.parse(bytes(base+"component/native-component.json")),adapter=JSON.parse(bytes(base+"native-c-adapter.json")),runtime=JSON.parse(bytes(base+"runtime.json"));
	for(const manifest of [component,adapter]) assert.deepEqual([manifest.bindingIrSha256,manifest.runtimeIdentity],[expected.binding,pkg.runtimeIdentity]);
	const libs=systemsNullLibraries(profile,m.files,component,adapter,runtime);for(const p of libs) validateNativeElf(bytes(p));
	const facts={archive: a.sha256,inner: sha256(inner),fileSet: sha256(canonicalJson(paths)),api: sha256(bytes(api)),libraries: Object.fromEntries(libs.map(p=>[p,m.files[p].sha256])),positions: systemsPositions,runtime: m.runtimeIdentity};
	if(wit)
	{
		const wasm=bytes("component/"+n+".wasm");assert.equal(wasm.subarray(0,8).toString("hex"),"0061736d0d000100");
		assert.equal(sha256(wasm),m.componentSha256);assert.ok(libs.includes("lib/libwasmtime.so"));
		facts.wit={component: m.componentSha256,interface: sha256(bytes("wit/"+n+".wit")),wasmtime: m.wasmtime};
	}
	if(rust) assert.ok(!files.has("build.rs"));
	return {facts,lock: rust?Buffer.from(bytes("Cargo.lock")):null};
}
/**
 * Only the real language's source-free installed and relocated outcomes qualify its positions.
 *
 * @param actual - One original consumer observation.
 * @param profile - Public language profile.
 * @param caller - Exact caller source digest.
 * @param pkg - Original verified package.
 * @param embedded - Independently opened archive.
 */
export function checkSystemsNullCalls(actual,profile,caller,pkg,embedded)
{
	const {checks}=systemsHostNull[profile];
	assert.deepEqual([actual.profile,actual.checks,actual.consumerSha256,actual.receiptSha256,actual.packageFileSetSha256],[profile,checks,caller,embedded.inner,embedded.fileSet]);
	assert.deepEqual(actual.positions,systemsPositions);assert.deepEqual(actual.packages,[pkg]);
	assert.deepEqual(actual.executions,[{checks,relocated: false},{checks,relocated: true}]);
	for(const k of ["offlineInstall","compilerFreePath","nestedOptionDistinct","invalidRepresentationRejected","ownershipCleanup","sourceFreeRelocatedExecution"]) assert.equal(actual[k],true,k);
	assert.equal(actual.invalidRepresentationEnforcement,["c","wit-wasi"].includes(profile)?"runtime-validation":"typed-public-carrier");
}
