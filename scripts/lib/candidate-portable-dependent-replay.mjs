/** @file Check the public interfaces, compiled component and offline resolver data from this exact wheel, gem and crate. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {portableLive,portableLiveBounds,portableLiveTrees} from "./candidate-portable-dependent.mjs";
import {boundaryOutput,liveRefinements} from "./candidate-managed-dependent.mjs";
import {openPortableRelease,checkFinVendorBytes} from "./candidate-language-fin-archives.mjs";
import {checkPortableFinApi,portableDirectFinTrial} from "./candidate-portable-direct-fin-trial.mjs";
const hash=v=>sha256(canonicalJson(v)),publicApi={python: "2ddd5986b0401af9b65fe617fa2147de5990aadaeb5da29d754c2d02e84e783f",ruby: "8eef15c9c784b0e2ae14f939d22a37444b2b8b07d97a6b77a62b1dcc0af86342",rust: "666a25b0d90c1c4f2c927c675c3c6a072df5b2c83f2b948a1e4e45f4d4be1ab2"};
const paths={python: "lean_dependentfin/__init__.pyi",ruby: "lib/lean_bridge/dependentfin.rb",rust: "src/lib.rs"};
/**
 * Verify a dependent Fin client against both its package and source inputs.
 *
 * @param t - Recorded downstream trial.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param pass - First or second isolated build.
 * @param release - Producer record for the selected release.
 * @param facts - Expected package metadata and hashes.
 * @param sources - Source identities for the downstream application.
 */
export function portableDependentTrial(t,route,pass,release,facts,sources)
{
	const hosts=Object.fromEntries(Object.entries(portableLive).map(([h,v])=>[h,{...v,source: sources["tests/fixtures/dependent-fin-consumers/"+h+"."+v.ext]}]));
	return portableDirectFinTrial(t,route,pass,release,facts,{hosts,trees: portableLiveTrees,api: publicApi,bounds: portableLiveBounds,output: boundaryOutput,success: ()=>"dependent-fin-ok"});
}
const dependentPublication={
	hosts: portableLive
	, name: "dependentfin"
	, module: "lean_dependentfin"
	, library: "libdependentfin.so"
	, paths
	, checkApi: (h,text)=>{const api=checkPortableFinApi(h,text,liveRefinements);assert.equal(api,publicApi[h]);return api;}};
/**
 * Inspect the portable dependent Fin archive and its resolution metadata.
 *
 * @param dir - Working directory for the selected host.
 * @param receipt - Authenticated package receipt.
 * @param modelBytes - Original serialized binding model.
 * @param vendor - Vendored dependencies for the offline consumer.
 * @param registry - Local package registry for the independent installation.
 * @param dependency - Required downstream dependency for the application.
 * @param publication - Published package inventory for this author route.
 */
export async function portableDependentArchive(dir,receipt,modelBytes,vendor,registry,dependency,publication=dependentPublication)
{
	const m=JSON.parse(modelBytes),facts={};
	assert.deepEqual(receipt.packages.map(p=>p.target).sort(),["cargo","pypi","rubygems"]);
	for(const [h,{target}] of Object.entries(publication.hosts))
	{
		const p=receipt.packages.find(p=>p.target===target),{members,base,embedded,inner,lock,distribution}=await openPortableRelease(dir,p,publication.name,publication.module,"lean-bridge-ordinary-python-package");
		const get=k=>{const v=members.get(k);assert.ok(v,k);return v;};assert.deepEqual(get(base+"component/model.json"),modelBytes);
		assert.deepEqual(JSON.parse(get(base+"component/binding-ir.json")),m.bindingIr);
		assert.deepEqual([embedded.name,embedded.version,embedded.sourceIdentity,embedded.bindingIrSha256,embedded.runtimeIdentity],[p.name,p.version,m.sourceIdentity,m.bindingIrSha256,p.runtimeIdentity]);
		assert.equal(sha256(get(base+"runtime.json")),p.runtimeIdentity);
		if(publication.checkPackage)await publication.checkPackage(get,base);
		if(publication.checkComponent)await publication.checkComponent(get,base+"component/");
		const text=get(publication.paths[h]),api=publication.checkApi(h,text.toString());
		const libs=[...members].filter(([f])=>basename(f)===publication.library);assert.equal(libs.length,1);const [[,elf]]=libs;assert.deepEqual(elf.subarray(0,6),Buffer.from([127,69,76,70,2,1]));
		const f=facts[h]={archive: p.artifacts[0].sha256,api,implementation: sha256(text),adapter: sha256(elf),inner,fileSet: hash(embedded.files),runtime: p.runtimeIdentity};
		if(h==="python")
		{
			const impl=get(publication.module+"/__init__.py");assert.equal(publication.checkApi(h,impl.toString()),api);f.interface=f.implementation;f.implementation=sha256(impl);
			const meta=get(distribution+".dist-info/METADATA").toString().split("\n\n",1)[0].split("\n");assert.ok(meta.includes("Requires-Python: >=3.11"));
			f.requires=meta.filter(line=>line.startsWith("Requires-Dist: ")).map(line=>line.slice(15));assert.deepEqual(f.requires,dependency?['typing_extensions (<5,>=4.6); python_version < "3.12"']:[]);f.dependency=dependency;
		}
		if(h==="rust")f.vendor=checkFinVendorBytes(registry,lock,vendor);
	}
	for(const k of ["runtime","adapter"])assert.equal(new Set(Object.values(facts).map(v=>v[k])).size,1);return facts;
}
