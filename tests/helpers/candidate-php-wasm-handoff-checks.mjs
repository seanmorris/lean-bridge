/** @file The wasm32 handoff cannot borrow the native model, lose the shared runtime, or substitute a package. */
import assert from "node:assert/strict";
import { copyFile,mkdir,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { observeJvmHandoff,stageObservedPackageTest } from "../../scripts/lib/candidate-handoff-observer.mjs";
import { checkPhpWasmHandoff } from "../../scripts/lib/candidate-php-wasm-handoff.mjs";

test("both original compound handoffs agree on the PHP-Wasm package graph, not native PHP",async()=>{
	const d=JSON.parse(await readFile(new URL("../../docs/evidence/php-wasm-compounds-20260920.json",import.meta.url)));
	assert.deepEqual(d.executions.map(r=>r.path),["ordinary-source","reviewed-ir"]);
	for(const r of d.executions)
	{
		const set=r.phpWasm.packageSet,model={pointerBits: 32,component: set.component};
		checkPhpWasmHandoff(model,set,r.packages);
		assert.throws(()=>checkPhpWasmHandoff({...model,pointerBits: 64},set,r.packages));
		assert.throws(()=>checkPhpWasmHandoff({...model,component: {name: "other"}},set,r.packages));
		for(const edit of [ps=>ps.pop(),ps=>{ps[0].target="php-native";},ps=>{ps[0].requires.pop();},ps=>{ps[0].artifacts[0].sha256="a".repeat(64);},ps=>{ps[0].artifacts[0].path="../another.zip";}])
		{
			const copy=structuredClone(r.packages); edit(copy); assert.throws(()=>checkPhpWasmHandoff(model,set,copy));
		}
	}
});

test("PHP-Wasm copies the exact original test and keeps the host choice out of native staging",async t=>{
	const root=fileURLToPath(new URL("../../",import.meta.url)),tmp=await mkdtemp(join(tmpdir(),"lb-php-wasm-stage-"));
	t.after(()=>rm(tmp,{recursive: true,force: true}));
	for(const suite of ["callables","structured-callables","compounds"])
	{
		const file="php-wasm-"+suite+".test.mjs",dir=join(tmp,suite),copy=await stageObservedPackageTest(root,file,dir,tmp,false,"php-wasm");
		assert.deepEqual(await readFile(copy),await readFile(join(root,"tests",file)));
		assert.ok((await readFile(join(dir,"tests/helpers/package-set.mjs"),"utf8")).includes('retain,"php-wasm"'));
		await assert.rejects(stageObservedPackageTest(root,file,dir,tmp));
		await assert.rejects(stageObservedPackageTest(root,"php-"+suite+".test.mjs",dir,tmp,false,"php-wasm"));
	}
});

test("the observer retains the Wasm subreceipt and selected 32-bit model, never the coexisting native model",async t=>{
	const tmp=await mkdtemp(join(tmpdir(),"lb-wasm-observe-")); t.after(()=>rm(tmp,{recursive: true,force: true}));
	const [row]=JSON.parse(await readFile(new URL("../../docs/evidence/php-wasm-compounds-20260920.json",import.meta.url))).executions;
	const release=join(tmp,"release"),project=join(tmp,"project"),handoff=join(tmp,"handoff"),out=join(tmp,"out");
	for(const dir of [project,handoff,out,...["native/component","php-wasm/component","packages/php-wasm"].map(p=>join(release,p))]) await mkdir(dir,{recursive: true});
	const model=JSON.stringify({pointerBits: 32,component: row.phpWasm.packageSet.component,sourceIdentity: {}}),set=JSON.stringify(row.phpWasm.packageSet);
	await writeFile(join(release,"native/component/model.json"),"not the model");
	await writeFile(join(release,"php-wasm/component/model.json"),model);
	await writeFile(join(release,"packages/php-wasm/php-wasm-package-set.json"),set);
	await writeFile(join(project,"lean-bridge.exports.json"),"{}");
	await writeFile(join(handoff,"package-set-receipt.json"),JSON.stringify({packages: row.packages}));
	const retain=async(src,dst)=>{await mkdir(dst);await copyFile(join(src,"package-set-receipt.json"),join(dst,"package-set-receipt.json"));};
	await observeJvmHandoff(release,handoff,out,retain,"php-wasm");
	assert.equal(await readFile(join(out,"ordinary-source/model.json"),"utf8"),model);
	assert.equal(await readFile(join(out,"ordinary-source/php-wasm-package-set.json"),"utf8"),set);
});
