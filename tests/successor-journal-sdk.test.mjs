/** @file Exercise the independent Journal contract and require each stock client to observe its own file mutation. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {journalSpec as spec} from "../scripts/lib/successor-journal-sdk.mjs";

test("Journal directly distinguishes the EIO exception from the same returned Except payload",()=>{
	const api=spec.review(),d=Object.fromEntries(api.declarations.map(x=>[x.name,x]));
	const e=api.errors.find(x=>x.id===d.choose.failure.errors[0]);assert.equal(e.id,"error:EIO.Journal.choose");
	assert.deepEqual(e.payload,d.choose.result.type);assert.deepEqual(e.payload.arguments.map(x=>x.name),["string","uint32"]);
	assert.deepEqual(d.read.failure.errors,["error:IO.Error"]);assert.deepEqual(d.echo.failure.errors,[]);
	for(const h of ["c","cpp"])
	{
		spec.client(h,f=>readFileSync(new URL("../"+f,import.meta.url)));
		assert.throws(()=>spec.client(h,()=>Buffer.from("int main() {}")));
	}
	assert.deepEqual(spec.sites,["declared-error","eio","io"]);
});
test("an exit code or a sibling client's file write is not a Journal observation",async t=>{
	const dirs=await Promise.all([0,1].map(()=>mkdtemp(join(tmpdir(),"journal-check-"))));t.after(()=>Promise.all(dirs.map(d=>rm(d,{recursive: true}))));
	await Promise.all(dirs.map(spec.prepareCall));await writeFile(join(dirs[0],"state"),"closed");
	const observed={effects: await spec.checkEffects(dirs[0])};await assert.rejects(spec.checkEffects(dirs[1]));
	const pair={pkg: observed,config: observed},trial={buildTree: observed,installed: pair,relocated: pair,reoccupied: pair};spec.checkTrial(trial);
	for(const stage of ["installed","relocated","reoccupied"])for(const method of ["config","pkg"])
		assert.throws(()=>spec.checkTrial({...trial,[stage]: {...pair,[method]: {effects: {state: "open"}}}}));
	assert.throws(()=>spec.checkTrial({...trial,buildTree: {}}));
});
