/** @file Exercise native PHP attribution before spending a hosted qualification slot. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {componentRecordFields} from "../scripts/lib/candidate-component-record-fields.mjs";
import {nativePhpCorpusLane,nativePhpCorpusPositions} from "../scripts/lib/successor-native-php-corpus.mjs";
import {phpCollectionConsumer} from "./helpers/php-collection-fixture.mjs";
import {collectionReviewedIr} from "./helpers/collection-fixture.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativePhpInstallGraph} from "../scripts/lib/successor-native-php-install.mjs";
import {nativePhpInventory} from "../scripts/lib/successor-native-php-inventory.mjs";

test("six native Composer receipts qualify only their own observed PHP cells",async()=>{
	const file="docs/evidence/successor-c601940/native-php-corpus-hosted.json";
	const raw=await readFile(new URL("../"+file,import.meta.url)).catch(e=>{if(e.code!=="ENOENT")throw e;return execFileSync("git",["show","HEAD:"+file]);});
	const bundle=JSON.parse(raw),ids=nativePhpInventory(bundle.suites);assert.deepEqual(bundle.positions,ids);assert.equal(ids.length,270);
	for(const change of [s=>{delete s.variants;},s=>{s.collections.hosted.upload=s.compounds.hosted.upload;},s=>{s.callables.installs["reviewed-ir"]=s.callables.installs["ordinary-source"];},s=>{s.variants.positions.push("php-native/variant/ordinary-source/result");},s=>{s.aliases.rows[0].facts.members[0].member="not_count";}])
	{
		const bad=structuredClone(bundle.suites);change(bad);assert.throws(()=>nativePhpInventory(bad));
	}
});

test("match the Composer ZIP, embedded runtime, and transitive Brick Math without a manual requirement",()=>{
	const name="lean-bridge-collections/api",version="1.0.0",sha=sha256("component"),zipSum="a".repeat(40),runtime=sha256("runtime");
	const component={name,version,require: {php: ">=8.2 <9","ext-ffi": "*","brick/math": "1.0.0"},dist: {type: "zip",url: "file:///original/project/feed/package.zip",shasum: zipSum}};
	const pkg={name,version,role: "component",ecosystem: "composer",requires: [],runtimeDelivery: "embedded",runtimeIdentity: runtime,artifacts: [{sha256: sha}]};
	const files=Object.fromEntries(["libleanshared","libcomponent","libnative","libapp"].map(n=>["native/linux-x64/"+n+".so",{bytes: 42,sha256: sha256(n)}]));
	const list=[component,{name: "brick/math",version}],manifest={require: {[name]: version},config: {"allow-plugins": false},repositories: [{"packagist.org": false},{type: "package"},{type: "package",package: component}]};
	const installedSha256=sha256("installed"),deployment=Object.fromEntries(Object.entries(files).map(([k,v])=>["vendor/"+name+"/"+k,v]));
	deployment["vendor/composer/installed.json"]={sha256: installedSha256};
	const e={manifest,manifestSha256: sha256(canonicalJson(manifest)),lock: {"packages-dev": [],packages: list},installed: {packages: list},archiveSha256: sha,packageReceipt: {runtimeIdentity: runtime,files},deployment,installedSha256};
	const graph=nativePhpInstallGraph(pkg,e,zipSum);assert.deepEqual(graph.direct,{[name]: version});assert.deepEqual(graph.resolved,{[name]: version,"brick/math": version});
	for(const alter of [v=>{v.manifest.require["brick/math"]=version;v.manifestSha256=sha256(canonicalJson(v.manifest));},v=>{v.installed.packages=v.installed.packages.slice(0,1);},v=>{v.installed.packages=[...v.installed.packages,{name: "extra",version}];},v=>{delete v.deployment["vendor/"+name+"/native/linux-x64/libleanshared.so"];},v=>{v.archiveSha256=sha256("other component");}])
	{
		const bad=structuredClone(e);alter(bad);assert.throws(()=>nativePhpInstallGraph(pkg,bad,zipSum));
	}
	assert.throws(()=>nativePhpInstallGraph(pkg,e,"b".repeat(40)));
});

test("native Composer cannot select the wasm32 job or omit a required suite",()=>{
	const lane=nativePhpCorpusLane("php-callables",1,2);
	assert.equal(lane.expectedUploads.length,6);assert.equal(new Set(lane.expectedUploads).size,6);assert.ok(lane.requireSuccess);
	assert.throws(()=>nativePhpCorpusLane("php-wasm-callables",1,2));assert.throws(()=>nativePhpCorpusLane("php-variants",0,2));
});
test("collection nested fields are not a substitute for invoking a public array operation",()=>{
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const ir=collectionReviewedIr(),src=phpCollectionConsumer("strict",route),fields=componentRecordFields("php-collections",ir,src);
		const row={path: route,facts: {fields}},check=(contract,client)=>nativePhpCorpusPositions("php-collections",contract,client,row);
		const ids=check(ir,src),prefix="php-native/";
		for(const shape of ["array","record"])for(const p of ["parameter","result","field"])assert.ok(ids.includes(prefix+shape+"/"+route+"/"+p));
		assert.ok(ids.includes(prefix+"bool/"+route+"/result"));
		assert.ok(!ids.includes(prefix+"uint32/"+route+"/parameter"));
		assert.throws(()=>check(ir,src.replace("same(callPublic($reverse, []), []);","")));
		const changed=structuredClone(ir);changed.declarations.find(d=>d.id==="lean:Collections.arrayReverseUInt32").result.type={kind: "primitive",name: "uint32"};
		assert.throws(()=>check(changed,src));
		assert.throws(()=>nativePhpCorpusPositions("php-collections",ir,src,{path: route,facts: {fields: fields.slice(1)}}));
	}
});
