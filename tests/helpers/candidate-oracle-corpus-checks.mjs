/** @file Check two-build archive retention and scope of the oracle observer without compiling Lean. */
import assert from "node:assert/strict";
import test from "node:test";
import { copyFile,mkdir,mkdtemp,readFile,readdir,rm,writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname,join } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { writePackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { observeOracleBuilds,oracleTargets,replayOraclePackageSet,retainOracleBuild } from "../../scripts/lib/candidate-oracle-handoff.mjs";
import { createPackageSetHandoff } from "./package-set.mjs";

test("both relocated receipts verify independently; identical archives occupy one blob per digest",async t=>{
	const {root: orig,receipt}=await createPackageSetHandoff(t), scratch=await mkdtemp(join(tmpdir(),"lb-oracle-retain-"));
	t.after(()=>rm(scratch,{recursive: true,force: true}));
	const project=join(scratch,"project"), output=join(scratch,"evidence");
	await mkdir(project); await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson({targets: Object.fromEntries(oracleTargets.map(t=>[t,{}]))}));
	const packages=receipt.packages.filter(p=>oracleTargets.includes(p.target)), profiles=receipt.profiles.filter(p=>p.id===packages[0].profile);
	const bindingIrSha256=profiles[0].bindingIrSha256, copies=[];
	for(const n of [0,1])
	{
		const root=join(scratch,"release-"+n); await mkdir(join(root,"native/component"),{recursive: true});
		for(const p of packages) for(const a of p.artifacts)
		{
			await mkdir(dirname(join(root,a.path)),{recursive: true}); await copyFile(join(orig,a.path),join(root,a.path));
		}
		await writePackageSetReceipt({root,component: receipt.component,source: receipt.source,profiles,packages});
		await writeFile(join(root,"native/component/model.json"),canonicalJson({bindingIrSha256,sourceIdentity: {sourceTreeSha256: receipt.source.treeSha256}}));
		copies.push(await retainOracleBuild({output: root,bindingIrSha256},project,output,"shop","ordinary-source"));
	}
	assert.deepEqual(copies[0],copies[1]); assert.equal((await readdir(join(output,"blobs"))).length,4);
	for(const n of [0,1])
	{
		const {result}=await replayOraclePackageSet(output,join(output,"shop/ordinary-source/release-"+n));
		assert.equal(result.receiptSha256,copies[n].receipt);
	}
	const first=packages[0].artifacts[0]; await writeFile(join(scratch,"release-1",first.path),"tampered");
	await assert.rejects(retainOracleBuild({output: join(scratch,"release-1"),bindingIrSha256},project,output,"telemetry","ordinary-source"));
	assert.equal(sha256(await readFile(join(output,"blobs",first.sha256))),first.sha256);
	await writeFile(join(output,"blobs",first.sha256),"substituted after collection");
	await assert.rejects(replayOraclePackageSet(output,join(output,"shop/ordinary-source/release-0")),/Archive differs/u);
	assert.ok(!(await readdir(output)).some(p=>p.startsWith(".restore-")));
});

test("only successful builds imported by the exact oracle helper are observed, without changing return values",async t=>{
	const root=await mkdtemp(join(tmpdir(),"lb-oracle-import-")); t.after(()=>rm(root,{recursive: true,force: true}));
	await mkdir(join(root,"src/build"),{recursive: true}); await mkdir(join(root,"tests/helpers"),{recursive: true});
	const body='import {buildCanonicalProject as build} from "../../src/build/canonical-build.mjs"; export {build};';
	for(const file of ["type-corpus-native","other"]) await writeFile(join(root,"tests/helpers",file+".mjs"),body);
	await writeFile(join(root,"src/build/canonical-build.mjs"),'export async function buildCanonicalProject(o){if(o.fail)throw Error("rejected");return o.value;}');
	const seen=[], stop=observeOracleBuilds(root,(built,options)=>{seen.push([built,options]);});
	try
	{
		const read=name=>import(pathToFileURL(join(root,"tests/helpers",name+".mjs")).href);
		const selected=await read("type-corpus-native"), other=await read("other");
		const req={value: {stable: true}};
		assert.equal(await selected.build(req),req.value); assert.equal(await other.build(req),req.value);
		await assert.rejects(selected.build({fail: true}),/rejected/u); assert.deepEqual(seen,[[req.value,req]]);
	}
	finally
{stop();}
});
