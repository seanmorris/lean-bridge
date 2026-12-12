/** @file The second build must have produced the same real bytes before its redundant copies can be retired. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {retainJvmSecondByReference,sharedJvmPaths} from "../scripts/lib/repaired-jvm-shared-archives.mjs";

test("a changed second build preserves all originals; equal copies become checked first-pass references",async t=>{
	const root=await mkdtemp(join(tmpdir(),"maven-shared-test-"));t.after(()=>rm(root,{recursive: true}));
	const paths=sharedJvmPaths("callables"),rows=new Map();
	for(const p of paths)
	{
		const [route,,...f]=p.split("/"),bytes=Buffer.from(p);
		if(!rows.has(route))rows.set(route,{path: route,artifacts: []});
		rows.get(route).artifacts.push({path: f.join("/"),bytes: bytes.length,sha256: sha256(bytes)});
		for(const pass of ["first","second"])
		{const path=join(root,pass,p);await mkdir(dirname(path),{recursive: true});await writeFile(path,bytes);}
	}
	const last=join(root,"second",paths.at(-1));await writeFile(last,"X".repeat(paths.at(-1).length));
	await assert.rejects(retainJvmSecondByReference(root,"callables",[...rows.values()]));
	for(const path of paths)assert.ok((await stat(join(root,"second",path))).isFile());
	await assert.rejects(stat(join(root,"second/shared-archives.json")),{code: "ENOENT"});
	await writeFile(last,paths.at(-1));
	const digest=await retainJvmSecondByReference(root,"callables",[...rows.values()]),raw=await readFile(join(root,"second/shared-archives.json"));
	assert.equal(digest,sha256(raw));assert.deepEqual(Object.keys(JSON.parse(raw)).sort(),paths.sort());
	for(const p of paths)
	{assert.equal(await readFile(join(root,"first",p),"utf8"),p);await assert.rejects(stat(join(root,"second",p)),{code: "ENOENT"});}
	assert.throws(()=>sharedJvmPaths("../wrong"));
});
