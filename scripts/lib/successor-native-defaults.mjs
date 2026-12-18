/** @file Verify the original optional-argument callers, compiler-authenticated defaults, and source-free SDK installations. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../../tests/helpers/closed-package-tar.mjs";
import {assertOptionalParameterIr,optionalParameterBinder,optionalParameterReview} from "../../tests/helpers/optional-parameter-fixture.mjs";
import {optionalParameterNativeRecordNames} from "../../tests/helpers/optional-parameter-packages.mjs";
import {checkOptionalParameterNativeRecords} from "../../tests/helpers/optional-parameter-native-report.mjs";
import {checkOptionalParameterWitRecords} from "../../tests/helpers/optional-parameter-wit-report.mjs";
import {checkCorpusTap} from "./candidate-npm-corpus.mjs";

export const defaultsProduct="c601940973e36c37c08b118f29538180f435b2ae",defaultsHarness="4693134eff4216096c854a40baed22df93003307";
export const defaultsTrees={native: {ordinary: "bb672472a5d9cf2d771fefc56cd2ec6ece944eb9709e7c0d2d33d6688edb27e3",reviewed: "a3ae1b2a9978e6889833f5fb5bb924067e5efb83cf1d8aaf81306f3e3cbd912c"},wit: {ordinary: "6517788b2aaf24b03807a5576b246540a2f114149c2f4d49221294b8beaaf7dd",reviewed: "fe1adb1ad685c1082f80657729e9791c144253064ba5b73045bbe72b93db39e4"}};
export const defaultsSources={c: "5c2f8b7bd70c4f14c7816afd0db93564874711efd06fab9d1326f58a5243fc2a",cpp: "87c3947e37ea89f21cc90add533691b71e882f79305a8cb32cf1a6bedfb40a47","wit-wasi": "89fcd35ca6be22dfcfe8cde5b0218cf350270cf12da92c83dda526f6a8600b17"};
/**
 * Which original clients belong to this qualification.
 *
 * @param kind - Native C-family or WIT.
 */
export function defaultsProfiles(kind)
{
	assert.ok(Object.hasOwn(defaultsTrees,kind));return kind==="native"?["c","cpp"]:["wit-wasi"];
}
const output=h=>"optional-parameter-"+h+":"+(h==="c"?22:21)+"\n",hash=v=>sha256(canonicalJson(v)),hex=v=>assert.match(v,/^[0-9a-f]{64}$/u);
/**
 * Require the actual installed and moved paths, not merely the same library bytes.
 *
 * @param row - SDK, loader and unchanged public executable observation.
 */
export function checkDefaultsMove(row)
{
	const {profile,stem,deployment,providers,binary}=row;hex(binary);
	const names=Object.keys(providers).sort(),component=names.filter(n=>/^libcomponent_[0-9a-f]{20}\.so$/u.test(n));assert.equal(component.length,1);
	assert.deepEqual(names,[...component,"libdefaults.so","liblean_bridge_native.so","libleanshared.so",...(profile==="c"?["libdefaults_gmp.so","libgmp.so.10"]:profile==="wit-wasi"?["libdefaults_wasmtime.so","libwasmtime.so"]:[])].sort());
	Object.values(providers).forEach(hex);
	assert.deepEqual(Object.keys(deployment).sort(),["installed","moved","reoccupied"]);
	for(const [stage,r] of Object.entries(deployment))
	{
		const prefix=profile+(stage==="installed"?"":"-relocated")+"/"+stem+"/lib/";
		assert.deepEqual(r,{binary,stdout: sha256(output(profile)),providers: Object.fromEntries(names.map(n=>[n,{file: prefix+n,sha256: providers[n]}]))});
	}
}
/**
 * Reconstruct the acceptances and match the retained compiler records to the exact installed archives.
 *
 * @param root - One route's evidence directory; sibling TAP belongs to the same job.
 * @param kind - Original native or WIT test.
 * @param route - Original author form.
 * @param product - Immutable product revision that supplied this package set.
 */
export async function inspectDefaultsRoute(root,kind,route,product=defaultsProduct)
{
	assert.ok(Object.hasOwn(defaultsTrees,kind)&&Object.hasOwn(defaultsTrees[kind],route));
	checkCorpusTap(await readFile(root+".tap","utf8"),(kind==="wit"?"installed optional-parameter WIT package reproduces and relocates ":"installed optional-parameter native packages reproduce and relocate ")+route);
	return inspectDefaultsRecords(root,kind,route,product);
}
/**
 * Verify a route's package and compiler evidence independently of its terminal TAP.
 *
 * @param root - Physical evidence directory.
 * @param kind - Native or WIT test family.
 * @param route - Required author route.
 * @param product - Immutable product revision that supplied this package set.
 */
export async function inspectDefaultsRecords(root,kind,route,product=defaultsProduct)
{
	return inspectSignatureRecords(root,kind,route,{
		tree: defaultsTrees[kind][route],sources: defaultsSources
		, name: kind==="wit"?"optionalparameters":"defaults"
		, api: "defaults",module: "Defaults",review: optionalParameterReview()
		, recordNames: optionalParameterNativeRecordNames
		, check: kind==="wit"?checkOptionalParameterWitRecords:checkOptionalParameterNativeRecords
		, ir: ir=>assertOptionalParameterIr(ir,[optionalParameterBinder(route)])
		, extra: h=>h==="cpp"?["cpp/explicit-null-negative.cpp"]:[]
		, finish: row=>checkDefaultsMove(row)
	},product);
}
/**
 * Authenticate a native/WIT signature test's compiled records, exact package bytes and installed observations.
 *
 * @param root - One independently authored release and both cold compiler records.
 * @param kind - Native C/C++ or WIT.
 * @param route - Mandatory author form.
 * @param spec - Pinned fixture-specific identities, compiler checks, controls and observations.
 * @param product - Immutable product revision that supplied this package set.
 */
export async function inspectSignatureRecords(root,kind,route,spec,product=defaultsProduct)
{
	assert.ok([defaultsProduct,workshopPackageProduct].includes(product));
	const wit=kind==="wit",read=p=>readFile(join(root,p)),args={route,producerCommit: product};
	const summary=await spec.check(read,args);
	const bytes=await read("report.json"),report=JSON.parse(bytes),profiles=defaultsProfiles(kind),tree=spec.tree;
	const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
	assert.deepEqual(receipt,report.receipt);assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.target).sort(),profiles);
	const inventory=["report.json","handoff/package-set-receipt.json","handoff/package-set-receipt.json.sha256"];
	for(const i of [0,1])for(const n of [...spec.recordNames,"configuration.json",spec.module+".lean","package-set-receipt.json"])inventory.push("build-"+i+"/"+n);
	const modelBytes=await read("build-0/model.json"),model=JSON.parse(modelBytes);
	assert.equal(model.sourceIdentity.sourceTreeSha256,tree);assert.equal(model.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(spec.review):null);
	spec.ir(model.bindingIr);const rows=[];
	for(const pkg of receipt.packages)
	{
		const h=pkg.target,name=spec.name,stem=name+"-1.0.0-"+h,[archive]=pkg.artifacts;
		assert.deepEqual([pkg.role,pkg.ecosystem,pkg.name,pkg.version,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length,archive.path],["component",h,name,"1.0.0","embedded",[],1,"archives/"+stem+".tar.gz"]);
		const path="handoff/"+archive.path;inventory.push(path);
		const files=readClosedPackageTarGz(await read(path),{root: stem}),raw=files.get("lean-bridge-package.json"),m=JSON.parse(raw);
		assert.deepEqual([m.ecosystem,m.name,m.runtimeIdentity,m.bindingIrSha256,m.glibcMinimumVersion],[h,name,pkg.runtimeIdentity,model.bindingIrSha256,"2.38"]);
		assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
		for(const [n,id] of Object.entries(m.files))
		{const b=files.get(n);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)},n);}
		assert.deepEqual(files.get("share/lean-bridge/component/model.json"),modelBytes);
		assert.deepEqual(files.get("share/lean-bridge/component/binding-ir.json"),await read("build-0/binding-ir.json"));assert.equal(sha256(files.get("share/lean-bridge/runtime.json")),pkg.runtimeIdentity);
		const o=wit?report.observation:report.observations.find(v=>v.profile===h),header=spec.api+(wit?"_wasmtime.h":h==="cpp"?".hpp":".h");
		const closure=wit?o.closure:o;assert.equal(sha256(raw),closure.receiptSha256);assert.equal(hash([...files.keys()].sort()),closure.packageFileSetSha256);
		assert.deepEqual(files.get("include/"+header),await read(h+"/"+header));assert.equal(o.consumerSha256,spec.sources[h]);
		inventory.push(h+"/consumer."+(h==="cpp"?"cpp":"c"),h+"/"+header,...spec.extra(h));
		if(wit)
		{
			const witFile=h+"/"+spec.api+".wit";inventory.push(witFile,h+"/component.wit");assert.equal(m.wasmtime,"42.0.1");
			assert.deepEqual(files.get("wit/"+name+".wit"),await read(witFile));assert.equal(sha256(files.get("component/"+name+".wasm")),m.componentSha256);
		}
		const providers=Object.fromEntries(Object.keys(o.deployment.installed.providers).map(n=>[n,m.files["lib/"+n].sha256]));
		const row={profile: h,stem,route,tree,archive,receipt: result.receiptSha256,model: sha256(modelBytes),binding: m.bindingIrSha256,runtime: m.runtimeIdentity,manifest: sha256(raw),caller: o.consumerSha256,header: o.headerSha256,binary: o.executableSha256,providers,deployment: o.deployment,report: sha256(bytes),summary};
		spec.finish(row,o,m,files);rows.push(row);files.clear();
	}
	assert.deepEqual(await nativeArtifactPaths(root),inventory.sort());return rows;
}
