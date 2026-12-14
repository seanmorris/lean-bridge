/** @file Inspect actual original/repaired PHP-Wasm callback source, reviewed trees and Lake inputs without running Lean or Emscripten. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,realpath,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendCallbackInputs,zendCallbackPins,zendCallbackInstallSources} from "./lib/candidate-zend-refined-callbacks.mjs";
const [checkout,...extra]=process.argv.slice(2);assert.ok(checkout&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const product=execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim();assert.ok([corpusCandidate,workshopPackageProduct].includes(product));const result={product,suites: {}};for(const suite of ["fin","subtype"])
{
	const inputs=await zendCallbackInputs(cwd,suite,product),{inspectLeanProject}=await inputs.load("src/analyze/lean-project.mjs"),{prepareLakeDependencySnapshot}=await inputs.load("src/build/lake-dependency-snapshot.mjs");assert.equal(sha256(canonicalJson(inputs.sources)),zendCallbackInstallSources[suite]);const temporary=await mkdtemp(join(tmpdir(),"lb-inspect-zend-callback-"));try
	{
		const authors={};for(const route of ["ordinary-source","reviewed-ir"])
		{
			const projectRoot=join(temporary,route),configuration=await inputs.configure(projectRoot,route),tree=(await inspectLeanProject(projectRoot)).sourceTreeSha256,lakeSnapshot=await prepareLakeDependencySnapshot({projectRoot,includeProject: true,allowMissingLock: true});assert.equal(tree,zendCallbackPins[suite].trees[route]);authors[route]={tree,configuration: sha256(canonicalJson(configuration)),snapshot: lakeSnapshot.sha256,review: route==="reviewed-ir"?zendCallbackPins[suite].review:null};
		}result.suites[suite]={sources: inputs.sources,review: zendCallbackPins[suite].review,authors};
	}finally
	{await rm(temporary,{recursive: true});}
}process.stdout.write(canonicalJson(result));
