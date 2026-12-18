/** @file Check the actual collection and compound author sources and downstream C/C++ callers before building a release. */
import assert from "node:assert/strict";
import {cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const repairedValueInputs={
	collections: "392238f0780f8dfeae6d779d8e68d29fb7d9fd048bcd882c7f4304d6afaa15ec"
	, compounds: "c998f39b0eacdf0e4f27850afabb828d0e989f23b9b669acdda111f8ae35ddf1"
};
/**
 * Reconstruct the two independently supplied author inputs without invoking the compiler or rewriting the fixture.
 *
 * @param cwd - Clean product checkout; its fixture loader resolves from the current directory.
 * @param suite - Collections or compounds.
 * @param ref - Authenticated reference containing exact caller and author identities.
 */
export async function nativeValueInputs(cwd,suite,ref)
{
	assert.equal(cwd,process.cwd());assert.ok(["collections","compounds"].includes(suite));
	const load=p=>import(pathToFileURL(join(cwd,p)).href),collections=suite==="collections";
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const fixtures=await load("tests/helpers/"+(collections?"collection-fixture":"compound-source-fixture")+".mjs");
	const c=collections?"collection":"compound",Module=collections?"Collections":"Compounds";
	const caller=(await load("tests/helpers/native-"+c+"-consumers.mjs"))["native"+(collections?"Collection":"Compound")+"Consumer"];
	const test=sha256(await readFile(join(cwd,"tests/native-"+suite+".test.mjs")));assert.equal(test,ref.test);
	const rows=[];
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-native-value-source-")),src=join(scratch,"project");
		try
		{
			if(collections)await fixtures.writeCollectionProject(src);else await cp(join(cwd,"tests/fixtures/onboarding/npm-compounds"),src,{recursive: true,errorOnExist: true});
			const targets=Object.fromEntries(["c","cpp"].map(h=>[h,{name: suite,version: "1.0.0"}]));
			const config={schemaVersion: 1,modules: [Module],targets,...route==="ordinary-source"?{exports: fixtures[c+"Signatures"].map(x=>x.name)}:{}};
			await writeFile(join(src,"lean-bridge.exports.json"),canonicalJson(config));
			if(route==="reviewed-ir")await writeFile(join(src,"reviewed.binding-ir.json"),canonicalJson(fixtures[c+"ReviewedIr"]()));
			const inv=await inspectLeanProject(src);
			for(const profile of ["c","cpp"])
			{
				const row=ref.rows.find(r=>r.path===route&&r.profile===profile),source=inv.sourceTreeSha256,client=sha256(await caller(profile));
				assert.deepEqual([source,client],[row.sourceTree,row.caller]);rows.push({route,profile,source,caller: client});
			}
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
	const inputs=sha256(canonicalJson({suite,test,rows}));assert.equal(inputs,repairedValueInputs[suite]);return inputs;
}
