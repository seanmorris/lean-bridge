/** @file Reconstruct the Shop or Telemetry author and stock client before allocating a hosted build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {oracleTargets,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {nativeOracleInputs} from "./lib/repaired-native-oracle-inputs.mjs";

const [checkout,library,route,...extra]=process.argv.slice(2);assert.ok(checkout&&["shop","telemetry"].includes(library)&&oracleRoutes.includes(route)&&!extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim(),load=p=>import(pathToFileURL(join(cwd,p)));
assert.equal(git("rev-parse","HEAD"),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.equal(git("rev-parse","HEAD:tests/fixtures/type-corpus"),"272948fe95fa46f8adc644b09e662f373350e9ae");
const info=await readFile(new URL("../docs/evidence/successor-c601940/native-oracle-coverage.json",import.meta.url));
assert.equal(sha256(info),"7102811a631e91ee55f029f6194f3a608fb2ec3587a09ca3fea7ee67cce4fbb4");
const previous=await readFile(new URL("../docs/evidence/successor-c601940/"+library+"-"+route+"-hosted.json",import.meta.url));
assert.equal(sha256(previous),JSON.parse(info).inputs[library+"/"+route]);const old=JSON.parse(previous);
const {corpusLibraries,corpusCases}=await load("tests/fixtures/type-corpus/cases.mjs"),l=corpusLibraries.find(x=>x.id===library);
const {prepareCorpusSources}=await load("tests/helpers/type-corpus-source.mjs"),{saveLakeFile}=await load("tests/helpers/lake-workspace.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{corpusReviewedIr}=await load("tests/helpers/type-corpus-reviewed-ir.mjs");
const {corpusCFamilySource}=await load("tests/helpers/type-corpus-c-source.mjs"),cleanups=[];
const config={schemaVersion: 1,modules: [l.module],targets: Object.fromEntries(oracleTargets.map(t=>[t,{name: library+"-corpus",version: "1.0.0"}]))};
const names=l.operations.map(n=>l.module+"."+n);
try
{
	const ctx=await prepareCorpusSources({after: f=>cleanups.push(f)},l,names,config.targets);
	if(route==="reviewed-ir")
	{
		await saveLakeFile(ctx.root,"lean-bridge.exports.json",canonicalJson(config));
		await saveLakeFile(ctx.root,"reviewed.binding-ir.json",canonicalJson(corpusReviewedIr(l)));
	}
	const tree=(await inspectLeanProject(ctx.root)).sourceTreeSha256;assert.equal(tree,old.source);
	const callers=Object.fromEntries(["c","cpp"].map(p=>[p,sha256(corpusCFamilySource(l,p))]));
	for(const [p,h] of Object.entries(callers))assert.equal(h,old.native[p].caller);
	const fixture=async name=>sha256(await readFile(join(cwd,"tests/fixtures/type-corpus",name)));
	const programs=Object.fromEntries(await Promise.all([l.oracle,"Corpus/Wire.lean","consumers/c-family.h","consumers/python.py","consumers/ruby.rb"].map(async f=>[f,await fixture(f)])));
	const inputs={tree,callers,programs,cases: sha256(canonicalJson(corpusCases(l)))};
	const pair=library+"/"+route;console.log(pair+" repaired oracle inputs "+nativeOracleInputs(pair,inputs));
}
finally
{for(const f of cleanups.reverse())await f();}
