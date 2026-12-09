/** @file Check the real offline npm install, its closed graph and archive provenance. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";
import test from "node:test";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {installZendNpmByName,zendNpmPackages} from "../../scripts/lib/candidate-zend-npm-install.mjs";
const sha=b=>createHash("sha256").update(b).digest("hex");
const rt="@lean-bridge/runtime",apps=["@example/php-workshop","@example/php-sidekick"],version="0.0.0-task1.r"+"a".repeat(64);
function archive(name,changes={}){
	const manifest={name,version:name===rt?version:"1.0.0",main:"index.cjs",...name===rt?{}:{dependencies:{[rt]:version}},...changes};
	const entries={"package.json":JSON.stringify(manifest),"index.cjs":name===rt?"module.exports=Object.freeze({})":"module.exports=require('@lean-bridge/runtime')"};
	const bytes=createDeterministicTarGzFromFiles({sourceDateEpoch:1,files:Object.entries(entries).map(([path,body])=>({path:"package/"+path,mode:0o644,bytes:Buffer.from(body)}))});
	return {name,version:manifest.version,bytes,sha256:sha(bytes)};
}
test("two application names resolve one byte-identical runtime in a fresh offline npm install",async t=>{
	const app=await mkdtemp(join(tmpdir(),"zend-offline-app-"));t.after(()=>rm(app,{recursive:true,force:true}));
	const archives=[...apps,rt].map(n=>archive(n)),result=await installZendNpmByName(app,archives);
	assert.deepEqual(Object.keys(result.direct).sort(),[...apps].sort());assert.equal(result.packages[rt].archive,archives[2].sha256);
	const require=createRequire(join(app,"index.cjs"));assert.strictEqual(require(apps[0]),require(apps[1]));
	const lock=JSON.parse(await readFile(join(app,"package-lock.json")));assert.equal(lock.packages[""].dependencies[rt],undefined);
	await assert.rejects(installZendNpmByName(app,archives),/empty downstream project/u);
});
test("reject missing or extra roles, changed bytes, mismatched runtime pins, or additional dependency sources before installation",()=>{
	const [app,peer,r]=[...apps,rt].map(n=>archive(n));
	for(const x of [[app,r],[app,app,r],[app,peer,r,r],[{...app,sha256:r.sha256},peer,r],
		[archive(app.name,{dependencies:{[rt]:"*"}}),peer,r],[archive(app.name,{optionalDependencies:{other:"1.0.0"}}),peer,r],
		[app,peer,archive(rt,{dependencies:{other:"1.0.0"}})],[app,peer,archive(rt,{scripts:{install:"unused"}})]])
		assert.throws(()=>zendNpmPackages(x));
});
