/** @file Ask the pinned native compiler whether an application may return a bare Fin to running Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,realpath,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {finLanguageRoutes} from "./lib/candidate-language-fin.mjs";

const [repo,dest,...rest]=process.argv.slice(2);assert.ok(repo && dest && !rest.length);
const cwd=await realpath(repo),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {callbackFinConfiguration,callbackFinFixture}=await load("tests/helpers/callback-fin-fixture.mjs");
const {reviewedCallbackFinReview}=await load("tests/helpers/reviewed-callback-fin-fixture.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const targets=Object.fromEntries(["pypi","rubygems","cargo"].map(t=>[t,{name: "reviewedcallbacks",version: "1.0.0"}]));
const bin=join(await realpath(process.env.LEAN_BRIDGE_LEAN_PREFIX),"bin/lean");
const lean=execFileSync(bin,["--version"],{encoding: "utf8",cwd}).trim();assert.match(lean,/^Lean \(version 4\.32\.2, /u);
const review=reviewedCallbackFinReview({hostReply: true}),bare=review.declarations.find(d=>d.name==="three");assert.ok(bare);
const id=bare.parameters[0].type.id,cb=review.types.find(t=>t.id===id),bound={kind: "fin",bound: "3"};
assert.deepEqual(cb.source.extensions["lean-lang.org/refinements"],{parameters: [bound],result: bound});
const files=git("ls-tree","-r","--name-only",corpusCandidate,"--",callbackFinFixture).toString().trim().split("\n");
assert.deepEqual(files.map(p=>basename(p)).sort(),["LICENSE","ReviewedCallbacks.lean","lakefile.toml","lean-toolchain","package.json"]);
const scratch=await mkdtemp(join(tmpdir(),"lb-r2-refusal-")),rows=[];
try
{
	for(const route of finLanguageRoutes)
	{
		const project=join(scratch,route),output=join(scratch,route+"-out");await mkdir(project);
		for(const p of files) await writeFile(join(project,basename(p)),git("show",corpusCandidate+":"+p),{flag: "wx"});
		const cfg={...callbackFinConfiguration(route),targets};
		if(route==="ordinary") cfg.exports.push("ReviewedCallbacks.three");else await writeFile(join(project,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		const {sourceTreeSha256: tree}=await inspectLeanProject(project);let refusal;
		await assert.rejects(buildCanonicalProject({projectRoot: project,outputRoot: output,targets: Object.keys(targets),environment: process.env,cache: {policy: "off",directory: null}}),e=>{
			assert.equal(e.code,"native-refinements-unsupported");assert.deepEqual(e.details,{declaration: "ReviewedCallbacks.three"});
			assert.equal(e.message,"ReviewedCallbacks.three: a host callback result needs a Fin-free failure value: scalar Fin, a Fin in its selected default, Subtype and checked records are refused");
			refusal={code: e.code,declaration: e.details.declaration,message: e.message};return true;
		});
		await assert.rejects(stat(join(output,"package-set-receipt.json")),{code: "ENOENT"});rows.push({route,tree,refusal});console.log(route+": "+refusal.message);
	}
}
finally
{await rm(scratch,{recursive: true});}
assert.notEqual(rows[0].tree,rows[1].tree);clean();
const result=canonicalJson({schemaVersion: 1,candidate: corpusCandidate,scope: "native-bare-application-fin-refusal",lean,targets: Object.keys(targets),review: sha256(canonicalJson(review)),callback: id,rows});
await writeFile(resolve(dest),result,{flag: "wx"});console.log("Bare application reply refusal: "+sha256(result));
