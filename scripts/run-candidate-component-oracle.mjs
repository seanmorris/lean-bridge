/** @file Collect one immutable source/route's shared Composer and WIT builds, exact archives and installed observations. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir,readFile,realpath,writeFile } from "node:fs/promises";
import { basename,join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { componentOracleTargets,observeOracleBuilds,oracleLibraries,oracleRoutes,retainOracleBuild } from "./lib/candidate-oracle-handoff.mjs";
import { componentOracleAgreement } from "./lib/candidate-component-oracle.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";

const [checkout,id,route,destination,...extra]=process.argv.slice(2);
const successor=extra.length===1 && extra[0]==="--successor";
assert.ok(destination && (successor || !extra.length) && oracleLibraries.includes(id) && oracleRoutes.includes(route));
const candidate=successor?"c601940973e36c37c08b118f29538180f435b2ae":corpusCandidate;
const cwd=await realpath(checkout),dest=resolve(destination); process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.equal(git("rev-parse","HEAD"),candidate); clean();
const fromCandidate=p=>import(pathToFileURL(join(cwd,p)).href);
const helper="tests/helpers/type-corpus-native.mjs",inventoryBlob=git("rev-parse","HEAD:docs/type-surface.v1.json");
assert.equal(inventoryBlob,successor?"bfe005cf3e42b3bda30e08cf6d8860dc26bbaae8":"9d53f1ca9575d4c2b518f2d8ed9e8762df976538");
const {corpusProfiles,validateCorpusObservation}=await fromCandidate("tests/helpers/type-corpus.mjs");
const {corpusLibraries,corpusCases,corpusHostCase}=await fromCandidate("tests/fixtures/type-corpus/cases.mjs");
const {validatePhpEvidence}=await fromCandidate("tests/helpers/type-corpus-php.mjs");
const {validateWitEvidence}=await fromCandidate("tests/helpers/type-corpus-wit-evidence.mjs");
const library=corpusLibraries.find(l=>l.id===id),cases=corpusCases(library),copies=[];
for(const p of componentOracleTargets)
{
	assert.deepEqual([corpusProfiles[p].target,corpusProfiles[p].transport],[p,"native"]);
	assert.ok(cases.every(c=>corpusHostCase(c,p).id===c.id));
}
const stop=observeOracleBuilds(cwd,async(built,opts)=>{
	assert.equal(basename(built.output),"release-"+copies.length); assert.ok(copies.length<2);
	copies.push(await retainOracleBuild(built,opts.projectRoot,dest,id,route,componentOracleTargets));
},successor);
const cleanup=[]; try
{
	const {runNativeCorpusLibrary}=await fromCandidate(helper);
	if(destination==="--preflight")
	{ assert.equal(typeof runNativeCorpusLibrary,"function"); console.log(id,route,cases.length,"catalog cases; preflight only"); }
	else
	{
		const verifier=process.env.GITHUB_SHA; assert.match(verifier,/^[0-9a-f]{40}$/u); await mkdir(dest);
		const runs=await runNativeCorpusLibrary({after: f=>cleanup.push(f),diagnostic: s=>console.log(id,route,s)},library,componentOracleTargets,{path: route});
		const original=canonicalJson(runs); await writeFile(join(dest,"runs.json"),original,{flag: "wx"});
		componentOracleAgreement(id,route,copies,runs);
		for(const r of runs)
		{
			const validate=obs=>validateCorpusObservation(library,cases,r.oracle,obs); validate(r.observation);
			if(r.profile==="php-native") validatePhpEvidence(r,library,validate); else validateWitEvidence(r,library);
		}
		const summary=canonicalJson({
			schemaVersion: 1
			, candidate
			, verifier
			, inventoryBlob
			, id
			, route
			, copies
			, helper: sha256(await readFile(join(cwd,helper)))
			, runs: sha256(original),oracle: runs[0].oracleEvidence.resultSha256
		});
		clean(); await writeFile(join(dest,"comparison.json"),summary,{flag: "wx"});
		console.log(id+"/"+route+" checked: "+sha256(summary));
	}
}
finally
{ stop(); for(const f of cleanup.reverse()) await f(); }
