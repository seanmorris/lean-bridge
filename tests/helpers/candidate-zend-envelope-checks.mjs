/** @file Exercise the receipt gates against the four original installed reports, without rebuilding or rerunning PHP. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import test from "node:test";
const original=process.env.LEAN_BRIDGE_ZEND_ENVELOPE;
const tool=n=>fileURLToPath(new URL("../../scripts/"+n+"-candidate-zend-envelope.mjs",import.meta.url));
const run=promisify(execFile);
test("both routes require every public caller and a transitive runtime, even if both builds report the same mistake",{skip: !original},async t=>{
	const root=await mkdtemp(join(tmpdir(),"zend-envelope-receipts-"));t.after(()=>rm(root,{recursive: true,force: true}));
	for(const pass of ["first","second"])for(const route of ["ordinary-source","reviewed-ir"])
{
		const n=pass+"-"+route;await mkdir(join(root,n));await copyFile(join(original,n,"build.json"),join(root,n,"build.json"));
		await copyFile(join(original,"named-"+n+".json"),join(root,"named-"+n+".json"));
}
	const check=dest=>run(process.execPath,[tool("check"),root,join(root,dest)]);
	await check("pass.json");
	const raw=await readFile(join(original,"named-first-reviewed-ir.json"));
	for(const [i,alter] of [
		q=>q.runs.pop(),q=>{q.runs[4]=q.runs[0];},q=>{q.driver="b".repeat(64);}

		, q=>{q.npm.direct["@lean-bridge/php-wasm-copied-runtime"]="1.0.0";}
		, q=>{q.npm.packages["php-wasm"].integrity="sha512-wrong";}].entries()){
		const q=JSON.parse(raw);alter(q);
		for(const pass of ["first","second"])await writeFile(join(root,"named-"+pass+"-reviewed-ir.json"),JSON.stringify(q));
		await assert.rejects(check("fail"+i+".json"),e=>e.code===1 && e.stderr.includes("AssertionError"));
		}
	const single=join(original,"first-ordinary-source");
	await assert.rejects(run(process.execPath,[tool("compare"),single,single]),e=>e.stderr.includes("need independently located builds"));
});
