/** @file Join actual relocated Wasmtime processes to the original installed component and both author inputs. */
import assert from "node:assert/strict";
import {readFile,rename,lstat} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readOwnedPerlCallbackVariantTar as unpack} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";

const hash=o=>sha256(canonicalJson(o)),host="wit-wasi";
export const witCheckedSpecs={
	subtype: {name: "callback-subtypes",checks: 26,exports: ["call-host","make-closure","call-host-mixed","make-mixed-closure"]}
	, fin: {name: "reviewed-callbacks",checks: 18,exports: ["scaler","counter","visit","apply"]}
};
/**
 * Check the WIT application's loaded libraries against the installed runtime.
 *
 * @param output - Installer or client output.
 * @param root - Root directory for this isolated replay.
 * @param installed - Installed runtime files.
 * @param checks - Expected number of downstream checks.
 * @param expected - Expected release or application observations.
 */
export function witRuntimeLibraries(output,root,installed,checks,expected)
{
	assert.deepEqual(Object.keys(output).sort(),["checks","loadedLibraries"]);assert.equal(output.checks,checks);
	assert.equal(new Set(output.loadedLibraries).size,output.loadedLibraries.length);
	const prefix=join(root,installed)+"/",local=[];
	for(const path of output.loadedLibraries)
	{if(path.startsWith(prefix))local.push(path.slice(prefix.length));
	else assert.match(path,/^(?:linux-vdso\.so\.\d+|\/(?:usr\/)?lib(?:64)?\/.+)$/u,"Unexpected runtime dependency "+path);}
	assert.deepEqual(local.sort(),expected);assert.ok(expected.includes("lib/libleanshared.so"));assert.ok(expected.includes("lib/libwasmtime.so"));
	return local;
}

/**
 * Called after the candidate itself has deleted the handoff and run its own two compiler-free replays.
 *
 * @param options - Client execution and installation settings.
 * @param run - Hosted workflow run metadata.
 * @param environment - Process environment supplied to the build.
 * @param kind - Selected callback family.
 */
export async function observeWitCallback(options,run,environment,kind)
{
	const spec=witCheckedSpecs[kind],{pkg,handoff,relocated}=options;
	assert.equal(pkg.name,spec.name);await assert.rejects(lstat(handoff),{code: "ENOENT"});
	const name=pkg.name+"-"+pkg.version+"-wit-wasi",moved=join(dirname(relocated),"wit-independent"),runs=[];
	for(const [i,root] of [relocated,moved].entries())
	{
		if(i)
		{await rename(relocated,moved);await assert.rejects(lstat(relocated),{code: "ENOENT"});}
		const receipt=await readFile(join(root,name,"lean-bridge-package.json")),m=JSON.parse(receipt);
		const files=Object.fromEntries(Object.entries(m.files).filter(([p])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p))),binary=join(root,"consumer");
		const result=await run(binary,[],root,environment);assert.equal(result.stderr,"");
		const output=JSON.parse(result.stdout),libraries=witRuntimeLibraries(output,root,name,spec.checks,Object.keys(files).sort());
		for(const lib of libraries)assert.equal(sha256(await readFile(join(root,name,lib))),files[lib].sha256);
		runs.push({moved: !!i,checks: output.checks,libraries,binary: sha256(await readFile(binary)),manifest: sha256(receipt)});
	}
	assert.deepEqual(runs[1],{...runs[0],moved: true});return {route: basename(dirname(relocated)),runs};
}

/**
 * Compare one callback route with its installation trace and source.
 *
 * @param dir - Working directory for the selected host.
 * @param kind - Selected callback family.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param report - Recorded installation results.
 * @param trace - Recorded launch and application observations.
 * @param source - Original source or archive input.
 */
export async function checkWitCallbackRoute(dir,kind,route,report,trace,source)
{
	const spec=witCheckedSpecs[kind],author=source.authors[route];assert.ok(spec&&author);assert.equal(trace.route,route);
	const {receipt,result}=await (await source.load("src/release/package-set-receipt.mjs")).readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
	const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs");
	assert.equal(receipt.source.treeSha256,author.tree);assert.equal(receipt.profiles.length,1);assert.equal(receipt.packages.length,1);
	const [profile]=receipt.profiles,[pkg]=receipt.packages,[ar]=pkg.artifacts,name=spec.name+"-1.0.0-wit-wasi";
	assert.deepEqual([pkg.target,pkg.ecosystem,pkg.name,pkg.version,pkg.requires,pkg.role,pkg.profile,pkg.runtimeIdentity,pkg.runtimeDelivery,ar.path,result.archives],
		[host,host,spec.name,"1.0.0",[],"component","native-library-v1",profile.runtimeIdentity,"embedded","archives/"+name+".tar.gz",1]);
	assert.deepEqual(await nativeArtifactPaths(dir),[ar.path,"package-set-receipt.json","package-set-receipt.json.sha256"].sort());
	const raw=await readFile(join(dir,ar.path));assert.deepEqual([raw.byteLength,sha256(raw)],[ar.bytes,ar.sha256]);
	const files=unpack(raw,name),get=k=>{const b=files.get(k);assert.ok(b,k);return b;},manifest=get("lean-bridge-package.json"),m=JSON.parse(manifest);
	assert.equal(manifest.toString(),canonicalJson(m));assert.deepEqual([...files.keys()].sort(),["lean-bridge-package.json",...Object.keys(m.files)].sort());
	for(const [path,item] of Object.entries(m.files))
	{const b=get(path);assert.deepEqual(item,{bytes: b.length,sha256: sha256(b)},path);}
	const modelBytes=get("share/lean-bridge/component/model.json"),model=JSON.parse(modelBytes),ir=JSON.parse(get("share/lean-bridge/component/binding-ir.json"));
	assert.deepEqual(ir,model.bindingIr);assert.deepEqual([profile.id,m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion,m.wasmtime,hashBindingIr(ir),m.runtimeIdentity],
		["native-library-v1","lean-bridge-ordinary-wit-package",host,spec.name,"1.0.0","2.38","42.0.1",profile.bindingIrSha256,profile.runtimeIdentity]);
	assert.deepEqual([m.bindingIrSha256,model.bindingIrSha256],[profile.bindingIrSha256,profile.bindingIrSha256]);
	assert.deepEqual(source.checkContract(ir),source.contract);const id=m.sourceIdentity;assert.deepEqual(id,model.sourceIdentity);
	assert.deepEqual([id.sourceTreeSha256,sha256(id.exportConfigurationSource),id.reviewedBindingIr?sha256(id.reviewedBindingIr.source):null],[author.tree,author.configuration,author.review]);
	assert.deepEqual(id.modules.filter(d=>d.module===source.spec.module).map(d=>d.source.sha256),[author.source]);
	const wasm=get("component/"+spec.name+".wasm");assert.equal(wasm.readUInt32BE(0),0x0061736d);assert.equal(sha256(wasm),m.componentSha256);
	assert.equal(sha256(get("share/lean-bridge/runtime.json")),m.runtimeIdentity);const wit=get("wit/"+spec.name+".wit").toString();
	for(const name of spec.exports)assert.ok(wit.includes(name+": func"),name);
	const libs=Object.fromEntries(Object.entries(m.files).filter(([p])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)));for(const p of Object.keys(libs))assert.equal(get(p).readUInt32BE(0),0x7f454c46);
	const obs=report.reports.filter(r=>r.route===route);assert.equal(obs.length,1);const [r]=obs;
	assert.deepEqual([r.profile,r.checks,r.consumerSha256,r.receiptSha256,r.bindingIrSha256,r.libraryClosureSha256,r.packageFileSetSha256],[host,spec.checks,source.callers[host],result.receiptSha256,m.bindingIrSha256,hash(libs),hash(m.files)]);
	for(const k of ["handoffRemovedBeforeReplay","runtimeOnly","sourceFreeExecution","offlineInstall","relocatedReplay","repeatExecution","sourceRemovedBeforeInstallation","compilerFreePath"])assert.equal(r[k],true,k);
	assert.deepEqual(trace.runs.map(v=>v.moved),[false,true]);const first=trace.runs[0];assert.deepEqual(trace.runs[1],{...first,moved: true});assert.match(first.binary,/^[0-9a-f]{64}$/u);
	assert.deepEqual([first.checks,first.libraries,first.manifest],[spec.checks,Object.keys(libs).sort(),sha256(manifest)]);
	return {route,tree: author.tree,receipt: result.receiptSha256,binding: profile.bindingIrSha256,runtime: profile.runtimeIdentity,archive: ar,manifest: first.manifest,model: sha256(modelBytes),component: m.componentSha256,wit: sha256(wit),libraries: libs,caller: r.consumerSha256,checks: spec.checks};
}
