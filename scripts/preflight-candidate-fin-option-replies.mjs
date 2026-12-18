/** @file Elaborate both authors on the original candidate before scheduling any package producer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview} from "./lib/candidate-fin-option-replies.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,destination,...rest]=process.argv.slice(2);assert.ok(checkout && destination && !rest.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const load=p=>import(pathToFileURL(join(cwd,p)).href);
const {buildElaboratedComponent}=await load("src/build/elaborated-component.mjs"),{createCompiledNativeModel,generateCompiledNativeLeanAdapters}=await load("src/build/native-graph-model.mjs");
const {reviewedContractDifference}=await load("src/analyze/reviewed-source.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const review=optionRepliesReview(),files=git("ls-tree","-r","--name-only",corpusCandidate,"--",optionRepliesFixture).toString().trim().split("\n");
assert.deepEqual(files.map(p=>basename(p)).sort(),["FinReplies.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"]);
const leanPrefix=await realpath(process.env.LEAN_BRIDGE_LEAN_PREFIX),lean=execFileSync(join(leanPrefix,"bin/lean"),["--version"],{encoding: "utf8"}).trim();
assert.match(lean,/^Lean \(version 4\.32\.2, /u);const root=await mkdtemp(join(tmpdir(),"lb-option-replies-")),routes=[];
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const config=optionRepliesConfig(route),dir=join(root,route);await mkdir(dir);
		for(const p of files) await writeFile(join(dir,basename(p)),git("show",corpusCandidate+":"+p),{flag: "wx"});
		await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(route==="reviewed") await writeFile(join(dir,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		const {sourceTreeSha256: sourceTree}=await inspectLeanProject(dir);let compiled;
		// Let the real candidate compiler generate its Lean adapters; stop at the C compilation boundary.
		const stop=new Error("finished Lean-only preflight");
		await assert.rejects(buildElaboratedComponent({
			projectRoot: dir
			, outputRoot: join(root,route+"-compiled")
			, engineRoot: cwd
			, leanPrefix
			, targets: Object.keys(config.targets)
			, profile: "native-library-v1"
			, receiptName: "native-component.json"
			, createModel: input=>createCompiledNativeModel(input,{nativeRefinements: true,nativeCallbackRefinements: true})
			, createAdapters: generateCompiledNativeLeanAdapters
			, compileComponent: async({model})=>{compiled=model;throw stop;}
		}),e=>{if(e!==stop) throw e;return true;});
		assert.equal(reviewedContractDifference(review,compiled.bindingIr),null);
		assert.deepEqual(compiled.exports.map(e=>e.name).sort(),review.declarations.map(d=>d.source.declaration).sort());
		const checks=Object.fromEntries(compiled.exports.map(e=>[e.name,e.refinements.parameters[0].result]));
		for(const [name,bound] of [["maybe","5"],["none0","0"],["wide","184467440737095516170"],["twice","5"]])
			assert.deepEqual(checks["FinReplies."+name],{kind: "option",arguments: [{kind: "fin",bound}]});
		routes.push({route,sourceTree,binding: compiled.bindingIrSha256,checks});console.log(route+" accepted optional host replies with all three bounds");
	}
}
finally
{await rm(root,{recursive: true});}
assert.notEqual(routes[0].sourceTree,routes[1].sourceTree);clean();
const out=canonicalJson({scope: "compiler-only-option-fin-replies",schemaVersion: 1,candidate: corpusCandidate,review: sha256(canonicalJson(review)),lean,routes});
await writeFile(resolve(destination),out,{flag: "wx"});console.log(sha256(out));
