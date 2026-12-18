/** @file Bind the original C11/C++20 callers, headers and relocated binaries to the same checked-subtype release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readOwnedPerlCallbackVariantTar as unpack} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {portableCheckedContract} from "./candidate-portable-checked.mjs";
import {reviewPath,independentSubtypeReview} from "./candidate-independent-subtype.mjs";
import {checkStockSubtype,subtypeProduct,subtypeProviders} from "./successor-native-subtype.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const nativeSubtypeTest="tests/callback-subtype-native-installed.test.mjs", nativeSubtypeTitle="ordinary and reviewed C-family callback Subtypes install from source-free archives";
export const profiles=["c","cpp"], routes=["ordinary","reviewed"];
const hash=o=>sha256(canonicalJson(o)), prefix="callbacksubtypes", moduleName="CallbackSubtypes";
const fixture="tests/fixtures/onboarding/callback-subtypes",caller=p=>"tests/fixtures/callback-subtype-consumers/"+p+"."+p;

/**
 * Reconstruct both authors and the original public caller from the pinned product.
 *
 * @param cwd - Clean product checkout.
 * @param product - Qualified immutable revision.
 */
export async function nativeSubtypeInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,subtypeProduct,workshopPackageProduct].includes(product));
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
	const raw=git("show",product+":"+reviewPath),review=independentSubtypeReview(raw),inputs={[reviewPath]: sha256(raw)};
	const paths=git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n");
	assert.deepEqual(paths.map(p=>basename(p)).sort(),["CallbackSubtypes.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"]);
	for(const path of [...paths,...profiles.map(caller),nativeSubtypeTest,...["callback-subtype-fixture","copied-fixture-install","callback-subtype-native-ci","callback-subtype-retained-packages","lake-workspace",...product===workshopPackageProduct?["pkg-config-arguments"]:[]].map(f=>"tests/helpers/"+f+".mjs")])
	{
		const expected=git("show",product+":"+path);assert.deepEqual(await readFile(join(cwd,path)),expected);inputs[path]=sha256(expected);
	}
	const {callbackSubtypeConfiguration}=await load("tests/helpers/callback-subtype-fixture.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const {compileCallableGraphPackageModel}=await load("src/backends/c/callable-graph-model.mjs");
	const files=Object.fromEntries(await Promise.all(profiles.map(async h=>[h,await readFile(join(cwd,caller(h)),"utf8")])));
	const callerBytes=(ir,host)=>{
		assert.ok(profiles.includes(host));if(host==="cpp")return files.cpp;
		const funcs=new Map(compileCallableGraphPackageModel(ir,["c"]).functions.map(f=>[f.field,f]));
		const macros=[
			["HOST_SCALAR",funcs.get("call_host").parameters[0].publicName]
			, ["HOST_MIXED",funcs.get("call_host_mixed").parameters[0].publicName]
			, ["CLOSURE_SCALAR",funcs.get("make_closure").result.publicOwnedName]
			, ["CLOSURE_MIXED",funcs.get("make_mixed_closure").result.publicOwnedName]
		];
		for(const [,name] of macros)assert.match(name,/^[A-Za-z_][A-Za-z0-9_]*$/u);
		return macros.map(([name,v])=>"#define "+name+" "+v+"\n").join("")+files.c;
	};
	const scratch=await mkdtemp(join(tmpdir(),"native-subtype-authors-")),authors={};
	try
	{for(const route of routes)
	{
		const dir=join(scratch,route),configuration={...callbackSubtypeConfiguration(route),targets: Object.fromEntries(profiles.map(h=>[h,{name: prefix,version: "1.0.0"}]))};
		await cp(join(cwd,fixture),dir,{recursive: true});await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(configuration),{flag: "wx"});
		if(route==="reviewed")await writeFile(join(dir,"api.binding-ir.json"),raw,{flag: "wx"});
		authors[route]={
			tree: (await inspectLeanProject(dir)).sourceTreeSha256
			, configuration: hash(configuration)
			, review: route==="reviewed"?sha256(raw):null
			, source: inputs[fixture+"/CallbackSubtypes.lean"]
		};
	}}finally
	{await rm(scratch,{recursive: true});}
	assert.notEqual(authors.ordinary.tree,authors.reviewed.tree);
	const contract=portableCheckedContract("callback-subtype",review);
	return {product,authors,review,inputs,contract,callerBytes,load,clean};
}

/**
 * Both processes must execute the same caller using the same shipped libraries; a second success flag alone is not a replay.
 *
 * @param trace - Frozen manually relocated application observations.
 * @param host - Original native host profile.
 * @param checks - Number of checked calls in the public application.
 * @param adapter - Name of the shipped adapter that must have been loaded.
 */
export function checkNativeSubtypeExecutions(trace,host,checks,adapter)
{
	assert.equal(trace.profile,host);assert.ok(profiles.includes(host));assert.equal(checks,host==="c"?16:13);
	assert.deepEqual([trace.compilerFreeExecution,trace.runpath],[true,"$ORIGIN/lib"]);
	assert.deepEqual(trace.runs.map(v=>v.relocated),[false,true]);
	const libraries=trace.runs[0].libraries;assert.deepEqual(libraries,[...new Set(libraries)].sort());
	assert.ok(libraries.includes("libleanshared.so"));assert.ok(libraries.includes(adapter));
	for(const v of trace.runs)
	{assert.equal(v.stdout,"callback-subtype-native-ok:"+checks+"\n");assert.deepEqual(v.libraries,libraries);}
}

/**
 * Inspect the tar bytes, not just the receipt or success report.
 *
 * @param dir - Exact retained release handoff.
 * @param source - Independent source reconstruction.
 * @param route - Authoring route of this release.
 * @param report - Original installed caller results.
 * @param observations - Archive-specific relocation checks for both languages.
 */
export async function checkNativeSubtypeHandoff(dir,source,route,report,observations)
{
	assert.ok(routes.includes(route));
	const {receipt,result}=await (await source.load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs");
	const author=source.authors[route];assert.equal(receipt.source.treeSha256,author.tree);assert.equal(result.archives,2);
	assert.equal(receipt.profiles.length,1);const [profile]=receipt.profiles;assert.equal(profile.id,"native-library-v1");
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),profiles);
	const packs={},expected=["package-set-receipt.json","package-set-receipt.json.sha256"];
	for(const h of profiles)
	{
		const pkg=receipt.packages.find(p=>p.target===h),name=prefix+"-1.0.0-"+h;
		assert.deepEqual([pkg.ecosystem,pkg.name,pkg.version,pkg.profile,pkg.role,pkg.runtimeIdentity,pkg.runtimeDelivery,pkg.requires],[h,prefix,"1.0.0",profile.id,"component",profile.runtimeIdentity,"embedded",[]]);
		const [a]=pkg.artifacts;assert.deepEqual(pkg.artifacts.map(x=>x.path),["archives/"+name+".tar.gz"]);expected.push(a.path);
		const bytes=await readFile(join(dir,a.path));assert.deepEqual([bytes.length,sha256(bytes)],[a.bytes,a.sha256]);const members=unpack(bytes,name);
		const get=k=>{const b=members.get(k);assert.ok(b,k);return b;},share=k=>get("share/lean-bridge/"+k);
		const manifest=get("lean-bridge-package.json"),m=JSON.parse(manifest);
		assert.deepEqual([...members.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
		for(const [f,v] of Object.entries(m.files))
		{const b=get(f);assert.deepEqual(v,{bytes: b.length,sha256: sha256(b)},f);}
		assert.deepEqual([m.name,m.ecosystem,m.kind,m.profile,m.pkgConfig,m.glibcMinimumVersion,m.bindingIrSha256,m.runtimeIdentity],[prefix,h,"lean-bridge-native-c-package",profile.id,prefix,"2.38",profile.bindingIrSha256,profile.runtimeIdentity]);
		const modelRaw=share("component/model.json"),model=JSON.parse(modelRaw),id=model.sourceIdentity,ir=JSON.parse(share("component/binding-ir.json"));
		assert.deepEqual(model.bindingIr,ir);assert.equal(model.bindingIrSha256,profile.bindingIrSha256);assert.deepEqual(portableCheckedContract("callback-subtype",ir),source.contract);
		assert.deepEqual([id.sourceTreeSha256,sha256(id.exportConfigurationSource),id.reviewedBindingIr?sha256(id.reviewedBindingIr.source):null],[author.tree,author.configuration,author.review]);
		assert.deepEqual(id.modules.filter(d=>d.module===moduleName).map(d=>d.source.sha256),[author.source]);
		assert.equal(sha256(share("runtime.json")),m.runtimeIdentity);const native=share("component/native-component.json");
		assert.equal(sha256(native),m.componentReceiptSha256);assert.equal(sha256(share("native-c-adapter.json")),m.adapterReceiptSha256);
		const [r]=report.reports.filter(v=>v.profile===h&&v.route===route),t=observations[h],caller=sha256(source.callerBytes(ir,h));
		assert.deepEqual([r.consumerSha256,r.receiptSha256,r.bindingIrSha256,r.checks],[caller,result.receiptSha256,m.bindingIrSha256,h==="c"?16:13]);
		const header=sha256(get("include/"+prefix+(h==="c"?".h":".hpp")));
		const nativeInfo=JSON.parse(native),component=nativeInfo.nativeLibrary.sha256;
		let names;
		if(source.product===subtypeProduct||source.product===workshopPackageProduct)
		{
			const selected=subtypeProviders(h,m,nativeInfo.library);
			checkStockSubtype(t,{profile: h,receipt: result.receiptSha256,caller,binding: profile.bindingIrSha256,archive: a,manifest: sha256(manifest),checks: r.checks,stdout: sha256("callback-subtype-native-ok:"+r.checks+"\n")},selected);
			names=Object.keys(selected);
		}else
		{
			assert.deepEqual([t.profile,t.source,t.header,t.manifest,t.fileSet,t.archive,t.runtime,t.binding,t.compilerFreeExecution,t.runpath],
				[h,caller,header,sha256(manifest),hash(m.files),a.sha256,m.runtimeIdentity,m.bindingIrSha256,true,"$ORIGIN/lib"]);
			checkNativeSubtypeExecutions(t,h,r.checks,"lib"+prefix+(m.exactIntegers?"_gmp":"")+".so");
			assert.match(t.executable,/^[a-f0-9]{64}$/u);assert.match(t.compiler.sha256,/^[a-f0-9]{64}$/u);assert.match(t.compiler.version,/^\d+\.\d+\.\d+$/u);
			names=t.runs[0].libraries;
		}
		const libraries={};for(const lib of names)
		{const b=get("lib/"+lib);assert.equal(b.readUInt32BE(0),0x7f454c46);libraries[lib]=sha256(b);}
		assert.equal(sha256(get("lib/"+nativeInfo.library)),component);
		packs[h]={archive: a,model: sha256(modelRaw),component,caller,header,manifest: sha256(manifest),libraries,checks: r.checks};
	}
	assert.equal(packs.c.model,packs.cpp.model);assert.equal(packs.c.component,packs.cpp.component);
	assert.deepEqual(await nativeArtifactPaths(dir),expected.sort());
	return {route,tree: author.tree,receipt: result.receiptSha256,binding: profile.bindingIrSha256,runtime: profile.runtimeIdentity,packs};
}
