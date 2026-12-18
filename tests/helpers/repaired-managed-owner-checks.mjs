/** @file The managed observer must force cache-off only on the target build and must verify the artifacts it returned. */
import assert from "node:assert/strict";
import test from "node:test";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
test("the managed build observer retains the real package receipt and the actual cache-off request",async t=>{
	const root=await realpath(await mkdtemp(join(tmpdir(),"managed-owner-observer-")));t.after(()=>rm(root,{recursive: true}));
	for(const path of ["tests","src/build","author","published/native/component","observed"])await mkdir(join(root,path),{recursive: true});
	const tree=sha256("fixture project"),binding=sha256("fixture API"),receipt=canonicalJson({source: {treeSha256: tree},profiles: [{bindingIrSha256: binding}]});
	await writeFile(join(root,"published/package-set-receipt.json"),receipt);await writeFile(join(root,"published/native/component/model.json"),canonicalJson({sourceIdentity: {sourceTreeSha256: tree},bindingIrSha256: binding}));
	const build='import assert from "node:assert/strict";export async function buildCanonicalProject(o){assert.equal(o.environment.key,17);assert.deepEqual(o.cache,{policy:"off",directory:null});return {bindingIrSha256:'+JSON.stringify(binding)+'};}';
	await writeFile(join(root,"src/build/canonical-build.mjs"),build);
	const file="tests/owned-checked-record-managed-packaging.test.mjs",run='import assert from "node:assert/strict";import {buildCanonicalProject} from "../src/build/canonical-build.mjs";const o={projectRoot:"author",outputRoot:"published",targets:["nuget"],environment:{key:17}};assert.equal((await buildCanonicalProject(o)).bindingIrSha256,'+JSON.stringify(binding)+');assert.ok(!Object.hasOwn(o,"cache"));';
	await writeFile(join(root,file),run);execFileSync(process.execPath,["--import",new URL("../../scripts/observe-managed-owner-build.mjs",import.meta.url).href,file],{cwd: root,env: {...process.env,LEAN_BRIDGE_MANAGED_OWNER_BUILDS: join(root,"observed")}});
	const b=JSON.parse(await readFile(join(root,"observed",tree+".json")));assert.deepEqual(b,{tree,binding,receipt: sha256(receipt),targets: ["nuget"],cache: {policy: "off",directory: null},author: sha256(join(root,"author")),output: sha256(join(root,"published"))});
});
