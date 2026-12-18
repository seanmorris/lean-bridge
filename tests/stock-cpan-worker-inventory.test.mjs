/** @file Distinguish measured CPAN installer representation changes from modified payloads without broad snapshot normalization. */
import assert from "node:assert/strict";
import {mkdtemp,mkdir,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {captureStockCpanWorkerInventory,checkStockCpanWorkerInventory,compareStockCpanWorkerInventories} from "../scripts/lib/stock-cpan-worker-inventory.mjs";
const payload="lib/perl5/Foo.pm",packlist="lib/perl5/auto/Foo/.packlist",meta="lib/perl5/arch/.meta/Foo-1/install.json";
const fixture=(suffix="A",reversed=false)=>{
	const prefix="/tmp/stock-cpan-workers-"+suffix+"/app/prefix",metadata={[packlist]: prefix+"/"+payload+"\n",[meta]: reversed?'{"version":"1","name":"Foo"}':'{"name":"Foo","version":"1"}'},files=Object.fromEntries(Object.entries({[payload]: "unchanged public module",...metadata}).map(([path,text])=>[path,{bytes: Buffer.byteLength(text),sha256: sha256(text)}]));return {prefix,files,metadata};
};
const digest=v=>sha256(canonicalJson(v.files));
test("complete CPAN file maps and verbatim metadata explain only checked install prefixes and JSON key order",()=>{
	const first=fixture(),second=fixture("B",true);checkStockCpanWorkerInventory(first,digest(first));assert.deepEqual(compareStockCpanWorkerInventories(first,second).map(r=>r.kind),["checked-install-prefix","json-key-order"]);
});
test("changed installed payloads, changed JSON values and unknown metadata changes cannot be normalized away",()=>{
	for(const damage of [
		v=>{v.files[payload].sha256="0".repeat(64);}
		, v=>{v.metadata[meta]='{"name":"Substituted","version":"1"}';v.files[meta]={bytes: Buffer.byteLength(v.metadata[meta]),sha256: sha256(v.metadata[meta])};}
		, v=>{delete v.metadata[meta];}
		, v=>{v.metadata[packlist]="/another/install/Foo.pm\n";v.files[packlist]={bytes: Buffer.byteLength(v.metadata[packlist]),sha256: sha256(v.metadata[packlist])};}
	]) {
		const bad=fixture("B",true);damage(bad);assert.throws(()=>compareStockCpanWorkerInventories(fixture(),bad));
	}
	const a=fixture(),b=fixture("B",true),path="lib/perl5/arch/.meta/Foo-1/MYMETA.yml";for(const [v,text]of [[a,"first"],[b,"different"]])
	{v.metadata[path]=text;v.files[path]={bytes: Buffer.byteLength(text),sha256: sha256(text)};}assert.throws(()=>compareStockCpanWorkerInventories(a,b),/unclassified installer metadata difference/u);
});
test("inventory capture reads actual metadata bytes and verifies the premeasured digests",async()=>{
	const root=await mkdtemp("/tmp/stock-cpan-workers-");try
	{
		const prefix=join(root,"app/prefix"),v=fixture();v.prefix=prefix;v.metadata[packlist]=prefix+"/"+payload+"\n";v.files[packlist]={bytes: Buffer.byteLength(v.metadata[packlist]),sha256: sha256(v.metadata[packlist])};for(const [path,text]of Object.entries(v.metadata))
		{await mkdir(join(prefix,path,".."),{recursive: true});await writeFile(join(prefix,path),text);}assert.deepEqual(await captureStockCpanWorkerInventory(prefix,v.files),v);await writeFile(join(prefix,meta),"changed");await assert.rejects(()=>captureStockCpanWorkerInventory(prefix,v.files));
	}finally
	{await rm(root,{recursive: true});}
});
test("cpanm may record another actually installed provided module, but not a missing target or changed distribution",()=>{
	const a=fixture(),b=fixture("B",true),other="lib/perl5/Foo/Other.pm",provides={Foo: {file: "lib/Foo.pm"},"Foo::Other": {file: "lib/Foo/Other.pm"}};
	for(const v of [a,b])
	{
		v.files[other]={bytes: 5,sha256: sha256("other")};v.metadata[meta]=JSON.stringify({name: "Foo",version: "1",target: v===a?"Foo":"Foo::Other",provides});v.files[meta]={bytes: Buffer.byteLength(v.metadata[meta]),sha256: sha256(v.metadata[meta])};
	}
	assert.ok(compareStockCpanWorkerInventories(a,b).some(d=>d.kind==="checked-cpan-provides-target"));for(const changed of [{target: "Missing"},{name: "Substitute"}])
	{
		const bad=structuredClone(b);bad.metadata[meta]=JSON.stringify({...JSON.parse(bad.metadata[meta]),...changed});bad.files[meta]={bytes: Buffer.byteLength(bad.metadata[meta]),sha256: sha256(bad.metadata[meta])};assert.throws(()=>compareStockCpanWorkerInventories(a,bad));
	}
});
test("perllocal comparison checks exact prefixes and preserves module, version and other POD content",()=>{
	const a=fixture(),b=fixture("B",true),path="lib/perl5/arch/perllocal.pod";
	for(const v of [a,b])
	{
		v.metadata[path]=["Runtime","Workshop","Peer"].map(n=>"=head2 Tue Dec 15 03:02:"+(v===a?"17":"49")+" 2026: C<Module> L<LeanBridge::"+n+"|LeanBridge::"+n+">\n\nC<installed into: "+v.prefix+"/lib/perl5>\nC<VERSION: 1>\n").join("\n");v.files[path]={bytes: Buffer.byteLength(v.metadata[path]),sha256: sha256(v.metadata[path])};
	}
	assert.ok(compareStockCpanWorkerInventories(a,b).some(d=>d.kind==="checked-install-prefix-and-time"));for(const [from,to]of [["VERSION: 1","VERSION: 2"],[b.prefix,"/another/prefix"],["Tue Dec 15","bad date"]])
	{
		const bad=structuredClone(b);bad.metadata[path]=bad.metadata[path].replace(from,to);bad.files[path]={bytes: Buffer.byteLength(bad.metadata[path]),sha256: sha256(bad.metadata[path])};assert.throws(()=>compareStockCpanWorkerInventories(a,bad));
	}
});
