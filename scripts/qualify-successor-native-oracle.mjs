/** @file Compare stock downstream Shop/Telemetry integrations with the original executable Lean oracle for the same authoring inputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {observeOracleBuilds,oracleLibraries,oracleProfiles,oracleRoutes,retainOracleBuild} from "./lib/candidate-oracle-handoff.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,library,route,dest,...extra]=process.argv.slice(2),repair=extra.length===1&&extra[0]==="--repair";
assert.ok(oracleLibraries.includes(library)&&oracleRoutes.includes(route)&&dest&&(!extra.length||repair));
const cwd=await realpath(checkout),verifierRoot=fileURLToPath(new URL("..",import.meta.url)),out=resolve(dest);
assert.equal(cwd,process.cwd());
const product=repair?workshopPackageProduct:"c601940973e36c37c08b118f29538180f435b2ae",git=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding: "utf8"}).trim();
const clean=()=>{assert.equal(git(cwd,"rev-parse","HEAD"),product);assert.equal(git(cwd,"status","--porcelain","--untracked-files=no"),"");};
clean();const verifier=git(verifierRoot,"rev-parse","HEAD");
const previous=async(id,pin)=>{
	const bytes=await readFile(join(verifierRoot,"docs/evidence/candidate-226b7fe8/native-oracle-"+id+".json"));
	assert.equal(sha256(bytes),pin);return JSON.parse(bytes);
};
const origin=await previous("corpus","0815333d1d3fc4a244372c909101a4913cf0d471d931a7c2ba4b864c88aabf73");
const baseline=await previous("deployment","b26761bcebcd53513175005d8299471b99c1c636c62d9d7fed467857297158aa");
const old=origin.accepted.find(r=>r.library===library && r.route===route);assert.ok(old);
const from=p=>import(pathToFileURL(join(cwd,p)));
const {corpusLibraries}=await from("tests/fixtures/type-corpus/cases.mjs"),l=corpusLibraries.find(x=>x.id===library);
// Use all four original author targets. A C-only author configuration would generate a different source identity.
const copies=[],cleanup=[];await mkdir(out);
const stop=observeOracleBuilds(cwd,async(built,options)=>{
	copies.push(await retainOracleBuild(built,options.projectRoot,out,library,route));
},true);
try
{
	const {runNativeCorpusLibrary}=await from("tests/helpers/type-corpus-native.mjs");
	const rows=await runNativeCorpusLibrary({after: f=>cleanup.push(f),diagnostic: s=>console.log(s)},l,oracleProfiles,{path: route});
	assert.equal(copies.length,2);const [first,second]=copies;assert.deepEqual(first,second);
	assert.deepEqual([first.source,first.model,first.bindingIr],[old.source,old.model,old.bindingIr]);
	assert.deepEqual(rows.map(r=>r.profile),oracleProfiles);
	const native={};
	for(const r of rows)
	{
		assert.deepEqual([r.sourceTreeSha256,r.bindingIrSha256,r.declarationEvidence.modelSha256,r.receiptSha256],[old.source,old.bindingIr,old.model,first.receipt]);
		assert.deepEqual([r.oracleEvidence.resultSha256,sha256(canonicalJson(r.oracle))],[old.oracle,old.oracle]);
		assert.equal(r.rejection.status,"unsupported");assert.equal(r.rejection.code,"native-elaboration-unsupported");
		if(!["c","cpp"].includes(r.profile))continue;
		const prior=baseline.trials.find(t=>t.library===library&&t.route===route&&t.profile===r.profile);
		const e=r.cFamily;assert.equal(e.consumerSourceSha256,prior.source);
		const {hostVersion,...observation}=r.observation;assert.ok(hostVersion);
		const rejected=observation.results.filter(x=>x.status==="rejected-at-compile-time");
		assert.ok(rejected.length && rejected.every(x=>x.diagnostics.length));
		observation.results=observation.results.filter(x=>x.status!=="rejected-at-compile-time");
		const observationBytes=canonicalJson(observation),fingerprint=sha256(JSON.stringify(JSON.parse(observationBytes)));
		assert.deepEqual([observation.results.length,observation.errors.length,fingerprint],[prior.control.results,prior.control.errors,prior.control.observation]);
		const libs=Object.fromEntries(Object.entries(e.libraries).map(([k,v])=>[k,v.sha256]));
		assert.deepEqual(Object.keys(e.stockDeployment).sort(),["cmake","pkg-config"]);
		for(const s of Object.values(e.stockDeployment))
		{
			assert.deepEqual(s.installed,libs);assert.deepEqual(s.relocated,libs);assert.equal(s.observation,sha256(observationBytes));
		}
		assert.equal(e.stockDeployment.cmake.stdout,e.stockDeployment["pkg-config"].stdout);
		native[r.profile]={archive: r.archiveSha256,caller: prior.source,observation: fingerprint,refusals: rejected.length,stock: e.stockDeployment,binaries: e.executables};
	}
	clean();const reports=canonicalJson(rows);await writeFile(join(out,"runs.json"),reports,{flag: "wx"});
	await writeFile(join(out,"qualification.json"),canonicalJson({product,verifier,library,route,copies,native,oracle: old.oracle,runs: sha256(reports)}),{flag: "wx"});
}
finally
{
	stop();for(const f of cleanup.reverse())await f();
}
