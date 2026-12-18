/** @file Inspect the actual installable native distribution, including its generated headers and model. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import {cppFinDispatchParameterNames,cppFinDispatchSymbols} from "../../tests/helpers/cpp-fin-dispatch.mjs";
import {nativeFinDispatchColumns} from "../../tests/helpers/native-fin-consumers.mjs";
import {nativeFinAdapterSymbol} from "../../tests/helpers/native-fin-dispatch.mjs";

/**
 * Return compact identities only; do not retain decompressed archives between targets.
 *
 * @param profile - Selected host and toolchain profile.
 * @param bytes - Original archive or receipt bytes.
 * @param pkg - Package record from the release receipt.
 * @param modelBytes - Original serialized binding model.
 * @param name - Expected package name.
 */
export function directFinPackage(profile,bytes,pkg,modelBytes,name="native-fin")
{
	assert.ok(name==="native-fin"||(name==="nativefin"&&profile==="c"));
	const [a]=pkg.artifacts,model=JSON.parse(modelBytes),base=name+"-1.0.0-"+profile,prefix=name.replaceAll("-","_");
	assert.deepEqual([model.component.id,model.bindingIr.component.id],[name+"@1.0.0",name+"@1.0.0"]);
	assert.deepEqual([bytes.length,sha256(bytes),a.path],[a.bytes,a.sha256,"archives/"+base+".tar.gz"]);
	const files=openTar(bytes,base),manifest=files.get("lean-bridge-package.json"),m=JSON.parse(manifest);
	assert.equal(manifest.toString(),canonicalJson(m));
	assert.deepEqual([m.ecosystem,m.runtimeIdentity,m.bindingIrSha256,m.component,m.glibcMinimumVersion],[profile,pkg.runtimeIdentity,model.bindingIrSha256,model.component,"2.38"]);
	assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),"lean-bridge-package.json"].sort());
	for(const [p,expected] of Object.entries(m.files))
	{const f=files.get(p);assert.deepEqual({bytes: f.length,sha256: sha256(f)},expected);}
	const embedded=p=>files.get("share/lean-bridge/"+p);assert.deepEqual(embedded("component/model.json"),modelBytes);
	assert.deepEqual(JSON.parse(embedded("component/binding-ir.json")),model.bindingIr);assert.equal(sha256(embedded("runtime.json")),m.runtimeIdentity);
	for(const [p,k] of [["component/native-component.json","componentReceiptSha256"],["native-c-adapter.json","adapterReceiptSha256"]])
		assert.equal(sha256(canonicalJson(JSON.parse(embedded(p)))),m[k]);
	const header=files.get("include/"+prefix+"."+(profile==="cpp"?"hpp":"h")),symbols=["impossible","label","mirror","only","succ_huge","twice","wrap"];
	for(const symbol of symbols)assert.match(header.toString(),new RegExp("\\b"+(profile==="cpp"?"":prefix+"_")+symbol+"\\s*\\("));
	if(name==="native-fin")assert.deepEqual(cppFinDispatchSymbols(model),nativeFinDispatchColumns);
	for(const e of model.exports)assert.equal(e.symbol,nativeFinAdapterSymbol(model.component.id,e.name));
	const libraries=Object.fromEntries(Object.entries(m.files).filter(([p])=>/^lib\/[^/]+\.so(?:\.\d+)*$/u.test(p)));
	for(const p of Object.keys(libraries))assert.deepEqual(files.get(p).subarray(0,6),Buffer.from([127,69,76,70,2,1]));
	return {
		header: sha256(header)
		, runtime: m.runtimeIdentity
		, fileSet: sha256(canonicalJson(m.files))
		, manifest: sha256(manifest)
		, libraries
		,
		...profile==="cpp"?{names: cppFinDispatchParameterNames(model)}:{}};
}
