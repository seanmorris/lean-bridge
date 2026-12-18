/** @file Recreate the repaired (or historical) author and both published callers; do not run Lean or claim installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,readFile,readdir,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {nestedMavenControl,nestedMavenRoutes} from "./lib/nested-maven-controls.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [kitPath,...extra]=process.argv.slice(2);assert.ok(kitPath&&!extra.length);
const kit=await realpath(kitPath);process.chdir(kit);
const git=(...a)=>execFileSync("git",a,{cwd: kit}),rev=git("rev-parse","HEAD").toString().trim();assert.ok([workshopPackageProduct,corpusCandidate].includes(rev));
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const load=p=>import(pathToFileURL(join(kit,p)));
const {nestedCheckedRecordJvmConfiguration: configure,nestedCheckedRecordJvmReview: review,nestedCheckedRecordJvmCaller: caller}=await load("tests/helpers/nested-checked-record-jvm-fixture.mjs");
const {nestedCheckedRecordFixture: fixture}=await load("tests/helpers/nested-checked-record-fixture.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const root=await mkdtemp(join(tmpdir(),"lb-nested-maven-authors-")),trees=new Set();
try
{
	for(const key of nestedMavenRoutes)
	{
		const [route,...s]=key.split("-"),mode=s.join("-"),c=await nestedMavenControl(route,mode),dir=join(root,key);
		const cfg=canonicalJson(configure(route,mode)),ir=canonicalJson(review(mode));
		await cp(fixture,dir,{recursive: true});await writeFile(join(dir,"lean-bridge.exports.json"),cfg,{flag: "wx"});
		if(route==="reviewed")await writeFile(join(dir,"api.binding-ir.json"),ir,{flag: "wx"});
		const names=(await readdir(dir)).sort();assert.deepEqual(names,Object.keys(c.author.inputs).sort());
		for(const f of names)assert.equal(sha256(await readFile(join(dir,f))),c.author.inputs[f],key+" "+f);
		const tree=(await inspectLeanProject(dir)).sourceTreeSha256;
		assert.deepEqual([tree,sha256(cfg),route==="reviewed"?sha256(ir):null],[c.author.tree,c.author.config,c.author.review]);
		assert.ok(!trees.has(tree));trees.add(tree);for(const h of ["java","kotlin"])assert.equal(sha256(await caller(h,route,mode)),c.clients[h].source);
		console.log(key,tree,"Java and Kotlin callers match");
	}
}finally
{await rm(root,{recursive: true});}
