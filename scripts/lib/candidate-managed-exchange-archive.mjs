/** @file Inspect all three received release archives and compare their compiled Lean component bytes. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {readClosedPackageZip} from "../../tests/helpers/closed-package-zip.mjs";
import {managedExchangeContract} from "./candidate-exchange-placements.mjs";

export const exchangeRoutes=["ordinary","reviewed"],exchangePackageNames={maven: "org.leanbridge:tariff-quotes",nuget: "tariff-quotes","php-native": "example/tariff-quotes"};
const json=b=>{const value=JSON.parse(b);assert.equal(b.toString(),canonicalJson(value));return value;};
/**
 * Inspect each package serially to bound memory. Do not substitute a separate build's model for an installed one.
 *
 * @param root - Verified original package set and archives.
 * @param facts - Two agreeing builds' receipt, runtime, model and artifact hashes.
 * @param author - Independently derived author inputs and function contracts.
 * @param tools - Pinned release receipt reader and inventory.
 */
export async function replayManagedExchangePackages(root,facts,author,tools)
{
	const {route,tree,source,reviewed,contract}=author;
	const {receipt,result}=await tools.readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
	const {packages,profiles}=receipt;
	assert.equal(profiles.length,1);assert.equal(profiles[0].id,"native-library-v1");assert.equal(result.archives,4);
	assert.deepEqual([facts.tree,facts.src,facts.receiptSha256,receipt.source.treeSha256,facts.packages],[tree,source,result.receiptSha256,tree,packages]);
	assert.deepEqual([profiles[0].bindingIrSha256,profiles[0].runtimeIdentity],[facts.binding,facts.runtime]);
	assert.deepEqual(packages.map(p=>p.target).sort(),Object.keys(exchangePackageNames).sort());
	const rows={},components=new Set(),files=["package-set-receipt.json","package-set-receipt.json.sha256"];
	for(const p of packages)
	{
		const {target}=p,jvm=target==="maven",php=target==="php-native",ecosystem=php?"composer":target;
		assert.deepEqual([p.name,p.version,p.ecosystem,p.role,p.profile,p.runtimeIdentity,p.runtimeDelivery,p.requires],[exchangePackageNames[target],"1.0.0",ecosystem,"component","native-library-v1",facts.runtime,"embedded",[]]);
		const ext=php?".zip":jvm?".jar":".nupkg",archive=p.artifacts.find(a=>a.path.endsWith(ext));assert.ok(archive);
		assert.equal(p.artifacts.length,jvm?2:1);files.push(...p.artifacts.map(a=>a.path));
		const bytes=await readFile(join(root,archive.path));assert.deepEqual([bytes.length,sha256(bytes)],[archive.bytes,archive.sha256]);
		const members=readClosedPackageZip(bytes),member=k=>{const b=members.get(k);assert.ok(b,k);return b;};
		const prefix=jvm?"META-INF/lean-bridge/":"lean-bridge/",path=prefix+"package-receipt.json",raw=member(path),m=json(raw);
		assert.deepEqual([m.kind,m.ecosystem,m.name,m.version,m.glibcMinimumVersion,m.bindingIrSha256,m.runtimeIdentity],["lean-bridge-owned-"+(php?"php":target)+"-package",ecosystem,p.name,p.version,"2.38",facts.binding,facts.runtime]);
		assert.deepEqual([...members.keys()].sort(),[path,...Object.keys(m.files)].sort());
		for(const [key,id] of Object.entries(m.files))
		{const b=member(key);assert.deepEqual(id,{bytes: b.length,sha256: sha256(b)});}
		const componentPath=prefix+"component/",modelRaw=member(componentPath+"model.json"),model=json(modelRaw),ir=json(member(componentPath+"binding-ir.json"));
		assert.equal(sha256(modelRaw),facts.model);assert.equal(model.bindingIrSha256,facts.binding);assert.equal(hashBindingIr(ir),facts.binding);
		assert.deepEqual(model.bindingIr,ir);assert.deepEqual(managedExchangeContract(ir),contract);
		assert.deepEqual(model.sourceIdentity,m.sourceIdentity);assert.equal(m.sourceIdentity.sourceTreeSha256,tree);
		assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,reviewed);assert.equal(m.sourceIdentity.modules.find(v=>v.module==="Owned").source.sha256,source);
		assert.equal(sha256(member(prefix+"runtime.json")),facts.runtime);
		const native=json(member(componentPath+"native-component.json")),libs=jvm?prefix+"native/linux-x64/":php?"native/linux-x64/":"runtimes/linux-x64/native/";
		const artifact=member(libs+native.library);assert.deepEqual(artifact.subarray(0,4),Buffer.from([127,69,76,70]));
		const compiled=sha256(artifact);assert.equal(compiled,native.nativeLibrary.sha256);components.add(compiled);assert.ok(member(libs+"libleanshared.so").length);
		let api;
		if(jvm)
		{
			const pom=p.artifacts.find(a=>a.path.endsWith(".pom"));assert.ok(pom);
			assert.deepEqual(member("META-INF/maven/org.leanbridge/tariff-quotes/pom.xml"),await readFile(join(root,pom.path)));
			assert.equal(m.namespace,"org.leanbridge.tariff_quotes");assert.equal(m.kotlin.namespace,m.namespace+".kotlin");
			api=Object.fromEntries(["org/leanbridge/tariff_quotes/Api.class","org/leanbridge/tariff_quotes/kotlin/Api.class"].map(k=>[k,sha256(member(k))]));
		}
		else if(php)
		{
			const composer=json(member("composer.json"));assert.equal(composer.scripts,undefined);assert.deepEqual(composer.autoload,{files: ["src/Api.php"]});
			assert.deepEqual(composer.require,{php: ">=8.2 <9","ext-ffi": "*","brick/math": "1.0.0"});api={"src/Api.php": sha256(member("src/Api.php"))};
		}
		else
		{
			const dll="lib/net8.0/"+m.assembly+".dll";api={[dll]: sha256(member(dll))};
			assert.deepEqual(member(dll).subarray(0,2),Buffer.from("MZ"));
		}
		rows[target]={name: p.name,archive: archive.sha256,artifacts: p.artifacts,manifest: sha256(raw),files: sha256(canonicalJson(m.files)),api,component: compiled};
	}
	assert.equal(components.size,1);assert.deepEqual(await tools.nativeArtifactPaths(root),files.sort());
	return {route,tree,source,reviewed: reviewed===null?null:sha256(reviewed),binding: facts.binding,model: facts.model,runtime: facts.runtime,component: [...components][0],receipt: result.receiptSha256,packages: rows,contract};
}
