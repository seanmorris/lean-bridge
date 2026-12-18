/** @file Check the closed generic applications actually shipped and exercised through the default Wasmtime SDK. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {nativeSpecializationTargets} from "../../tests/helpers/native-specialization-install.mjs";
import {specializationSelection,specializedApplications,specializationShapes} from "./candidate-specialization.mjs";

export const witSpecialTrees={"ordinary-source": "c8222924652b0c2ec42fcb4899962c5044955dcb6f4b9c378d6183884a47b7a5","reviewed-ir": "de667baa259f90698cd2be58cf4895622f17d7bee0d13dd5803c2be7a6509b4c"};
export const witSpecialCaller="b0f7868d0faaf1de3e550c35293f50c3a8da0d9db8390c683a54d7ba22f08b15",witSpecialLean="a4578c3de5657f52e602449a567eb43e1b0be32015ce9a3bad793a3de75ca693";
export const witSpecialOutput="specialization-ok:2021\n",witSpecialStem="specialized-1.0.0-wit-wasi";
const hex=v=>assert.match(v,/^[0-9a-f]{64}$/u),hash=v=>sha256(canonicalJson(v));
/**
 * Select only the public Wasmtime package output and the appropriate ordinary or reviewed author configuration.
 *
 * @param route - Immutable author path.
 */
export const witSpecialConfig=route=>({...specializationSelection(route).configuration,targets: Object.fromEntries([nativeSpecializationTargets["wit-wasi"]])});
/**
 * Check actual mapped paths, including after a competing copy occupies the old location.
 *
 * @param trial - One independent compilation and execution of the original WIT caller.
 * @param providers - Library digests authenticated by the package.
 */
export function checkWitSpecialTrial(trial,providers)
{
	const libs=Object.keys(providers).sort(),components=libs.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));
	assert.equal(components.length,1);assert.deepEqual(libs,[...components,"libspecialized.so","libspecialized_wasmtime.so","liblean_bridge_native.so","libleanshared.so","libwasmtime.so"].sort());Object.values(providers).forEach(hex);
	const {stages,binary,caller,checks,author,consumer}=trial;hex(binary);hex(author);hex(consumer);assert.notEqual(author,consumer);
	assert.deepEqual([caller,checks],[witSpecialCaller,2021]);assert.deepEqual(Object.keys(stages).sort(),["installed","moved","reoccupied"]);
	for(const [s,observed] of Object.entries(stages))
	{
		const prefix=(s==="installed"?"wit-wasi":"wit-wasi-relocated")+"/"+witSpecialStem+"/lib/";
		assert.deepEqual(observed,{binary,stdout: sha256(witSpecialOutput),providers: Object.fromEntries(libs.map(n=>[n,{file: prefix+n,sha256: providers[n]}]))});
	}
}
/**
 * Reconcile the compiler model and the original archive (the second pass shares only byte-identical archive data).
 *
 * @param folder - One build's compiler records and receipt.
 * @param route - Independently specified author route.
 * @param blobs - Handoff retaining the original compressed SDK.
 */
export async function inspectWitSpecialPackage(folder,route,blobs=join(folder,"handoff"))
{
	const {expected}=specializationSelection(route);
	return inspectWitValuePackage(folder,route,blobs,{expected,tree: witSpecialTrees[route],config: witSpecialConfig(route),module: "Specialized",lean: witSpecialLean,name: "specialized",contract: specializedApplications});
}
/**
 * Verify the compiler inputs and nested files of an ordinary Wasmtime SDK, independently of the downstream program.
 *
 * @param folder - Compiler and package evidence.
 * @param route - Author path.
 * @param blobs - Directory containing the original archives.
 * @param spec - Pinned source, package coordinates and independently supplied API.
 */
export async function inspectWitValuePackage(folder,route,blobs,spec)
{
	const {expected,tree,name}=spec,stem=name+"-1.0.0-wit-wasi",modelBytes=await readFile(join(folder,"model.json")),model=JSON.parse(modelBytes);
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(folder,"handoff/package-set-receipt.json"),artifactRoot: blobs});
	assert.equal(modelBytes.toString(),canonicalJson(model));const si=model.sourceIdentity,ir=model.bindingIr;
	assert.deepEqual([si.sourceTreeSha256,receipt.source.treeSha256,si.exportConfigurationSource,si.reviewedBindingIr?.source??null],[tree,tree,canonicalJson(spec.config),route==="reviewed-ir"?canonicalJson(expected):null]);
	assert.deepEqual(si.modules.filter(m=>m.module===spec.module).map(m=>m.source.sha256),[spec.lean]);
	const contract=spec.contract(ir);assert.deepEqual(contract,spec.contract(expected));assert.equal(model.bindingIrSha256,hashBindingIr(ir));spec.checkModel?.(model);
	assert.equal(receipt.packages.length,1);const [pkg]=receipt.packages,[archive]=pkg.artifacts;
	assert.deepEqual([pkg.target,pkg.role,pkg.profile,pkg.ecosystem,pkg.name,pkg.version,pkg.requires,pkg.runtimeDelivery,pkg.artifacts.length,archive.path],["wit-wasi","component","native-library-v1","wit-wasi",name,"1.0.0",[],"embedded",1,"archives/"+stem+".tar.gz"]);
	const files=readClosedPackageTarGz(await readFile(join(blobs,archive.path)),{root: stem}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
	assert.deepEqual([m.name,m.version,m.ecosystem,m.kind,m.wasmtime,m.glibcMinimumVersion,m.runtimeIdentity,m.bindingIrSha256],[pkg.name,pkg.version,pkg.target,"lean-bridge-ordinary-wit-package","42.0.1","2.38",pkg.runtimeIdentity,model.bindingIrSha256]);
	assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	for(const [p,id] of Object.entries(m.files))
	{const b=files.get(p);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)},p);}
	assert.deepEqual(files.get("share/lean-bridge/component/model.json"),modelBytes);assert.deepEqual(JSON.parse(files.get("share/lean-bridge/component/binding-ir.json")),ir);
	spec.checkPackage?.(files,ir);
	assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);assert.equal(sha256(files.get("component/"+name+".wasm")),m.componentSha256);
	const document=f=>JSON.parse(files.get(f));
	const required=[document("share/lean-bridge/component/native-component.json").library,document("share/lean-bridge/native-c-adapter.json").library,document("native-wit-adapter.json").library,"libwasmtime.so","liblean_bridge_native.so","libleanshared.so"];
	const providers=Object.fromEntries(required.map(n=>[n,m.files["lib/"+n].sha256]));
	const row={route,tree,model: sha256(modelBytes),contract: hash(contract),binding: model.bindingIrSha256,receipt: result.receiptSha256,archive,manifest: sha256(raw),runtime: pkg.runtimeIdentity,component: m.componentSha256,providers};
	files.clear();return row;
}
/**
 * A real run on both cold builds of each author supports precisely three signatures, not the unspecialized declarations.
 *
 * @param rows - Authenticated package and original application trials by route.
 */
export function witSpecialPositions(rows)
{
	assert.deepEqual(rows.map(r=>r.route),Object.keys(witSpecialTrees));const roots=[];
	for(const {route,tree,trials,providers,archive,contract,...r} of rows)
	{
		assert.equal(tree,witSpecialTrees[route]);assert.equal(contract,hash(specializedApplications(specializationSelection(route).expected)));
		for(const k of ["model","binding","receipt","manifest","runtime","component"])hex(r[k]);
		hex(archive.sha256);assert.ok(Number.isSafeInteger(archive.bytes)&&archive.bytes>0);assert.equal(archive.path,"archives/"+witSpecialStem+".tar.gz");
		assert.equal(trials.length,2);for(const t of trials)
		{checkWitSpecialTrial(t,providers);roots.push(t.author,t.consumer);}
	}
	assert.equal(new Set(rows.map(r=>r.archive.sha256)).size,2);assert.equal(new Set(roots).size,8);
	return rows.flatMap(r=>specializationShapes.map(s=>["wit-wasi",s,r.route,"signature"].join("/"))).sort();
}
