/** @file The stock WIT proof needs the original rejection and wide-value callers plus the actual mapped providers. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {link,mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {finPrograms,finReview,checkFinWitTrial} from "../scripts/lib/successor-wit-fin.mjs";
import {finMappedProviders} from "../scripts/lib/successor-wit-fin-trial.mjs";
import {witFinOriginal,witFinBoundary} from "../scripts/lib/candidate-wit-direct-fin.mjs";
import {portableFinOutput} from "../scripts/lib/candidate-direct-fin-portable.mjs";

test("fixed Wasmtime Fin credit requires two distinct original programs and their full outputs at every stage",async()=>{
	const bytes=await finPrograms(f=>readFileSync(new URL("../"+f,import.meta.url)));assert.equal(finReview().declarations.length,7);
	const libs=Object.fromEntries(["libcomponent_"+"c".repeat(20)+".so","libnativefin.so","libnativefin_wasmtime.so","libwasmtime.so","liblean_bridge_native.so","libleanshared.so"].sort().map(n=>[n,sha256(n)]));
	const clients={};for(const [id,b] of Object.entries(bytes))
	{
		const source=sha256(b),binary=sha256("exe"+id),original=id==="original";assert.equal(source,original?witFinOriginal:witFinBoundary);
		const value={hostVersion: "42.0.1",checks: original?2027:14,rejections: original?1013:0,results: original?[]:[portableFinOutput]};
		clients[id]={source,binary,stages: Object.fromEntries(["installed","moved","reoccupied"].map(k=>[k,{binary,value,providers: Object.fromEntries(Object.entries(libs).map(([n,h])=>[n,{file: (k==="installed"?k:"moved")+"/lib/"+n,sha256: h}]))}]))};
	}
	const t={author: sha256("author"),consumer: sha256("consumer"),clients};checkFinWitTrial(t,libs);
	for(const damage of [r=>{r.original.stages.reoccupied=r.original.stages.installed;},r=>{delete r.boundary;},r=>{r.original.stages.moved.value.rejections=0;},r=>{r.boundary.stages.installed.value.results=[];}])
	{const bad=structuredClone(t);damage(bad.clients);assert.throws(()=>checkFinWitTrial(bad,libs));}
});
test("an identical copy in the old prefix cannot satisfy the mapped-provider check",async t=>{
	const root=await mkdtemp(join(tmpdir(),"wit-provider-"));t.after(()=>rm(root,{recursive: true}));
	const old=join(root,"old/lib"),moved=join(root,"moved/lib"),name="libnativefin.so";for(const d of [old,moved])await mkdir(d,{recursive: true});
	await writeFile(join(moved,name),"same bytes");await link(join(moved,name),join(old,name));const expected={[name]: sha256("same bytes")};
	const check=paths=>finMappedProviders({checks: 14,loadedLibraries: paths},join(root,"moved"),root,expected);
	assert.equal((await check([join(moved,name)])).providers[name].file,"moved/lib/"+name);
	for(const files of [[join(old,name)],[],[join(old,name),join(moved,name)]])await assert.rejects(check(files));
});
