/** @file Inspect actual complete original/repaired recursive wasm32 authors and real Lake dependency captures without compiling. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {zendEnvelopeInputs} from "./lib/candidate-zend-envelope-inputs.mjs";
const [checkout,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length);const cwd=await realpath(checkout),product=execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),inputs=await zendEnvelopeInputs(cwd,product),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs"),hash=v=>sha256(canonicalJson(v)),authors={};for(const route of ["ordinary-source","reviewed-ir"])
{
	const temporary=await mkdtemp(join(tmpdir(),"lb-zend-envelope-inspect-"));try
	{
		const projectRoot=join(temporary,"author"),configuration=await inputs.configure(projectRoot,route),tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(tree,inputs.history.routes[route].tree);authors[route]={tree,configuration: hash(configuration),snapshot: lakeSnapshot.sha256,review: route==="reviewed-ir"?hash(inputs.review):null};
	}finally
	{await rm(temporary,{recursive: true});}
}process.stdout.write(canonicalJson({product,sources: inputs.sources,review: hash(inputs.review),authors}));
