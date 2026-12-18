/** @file Rebuild the frozen Watch cursor sources and archived reviews on both WIT ABIs. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,output,flag,revision=corpusCandidate,...extra]=process.argv.slice(2);
assert.ok(checkout && output && !extra.length && (flag===undefined||flag==="--revision"&&process.argv.length===6));
assert.match(revision,/^[0-9a-f]{40}$/u);
const candidate=await realpath(checkout),dest=resolve(output),run=promisify(execFile);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),revision);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
process.chdir(candidate);
const load=p=>import(pathToFileURL(join(candidate,p)));
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const trees={
	pollable: ["30f944e18322f79287893e268893ca62e4656b079991c04d81a773695f2d92d3","f024860e0aa1d847cc7717712c2dce301615a5e5771179628617c2e2e68482ff"]
	, canonical: ["1235d1ef3e2e3b4708d386b0b3e219a6a1a5116bc4acb86addb4d0b52563ae23","1977039b5ddd55219a5ea13ac778932b1413cd0d799934f48f498a167837c139"]
};
const rows={},reviews={};
await mkdir(dest);
for(const [mode,profile] of [["pollable","native-wit-task-v1"],["canonical","native-wit-canonical-task-v1"]])
{
	const canonical=mode==="canonical",counts=canonical?"Watch.closedNow":"Watch.closed";
	const review=new URL("../tests/fixtures/candidate-wit-cursors/"+mode+".binding-ir.json",import.meta.url);
	const original=JSON.parse((await run("git",["show",corpusCandidate+":docs/evidence/wit-async-installed-20261126/"+profile+"-reviewed.json"],{cwd: new URL("../",import.meta.url)})).stdout).release;
	assert.deepEqual([original.profile,original.route,original.name,original.reviewedSourceSha256],[profile,"reviewed","watch",sha256(await readFile(review))]);
	reviews[mode]={archive: original.archiveSha256,receipt: original.receiptSha256,source: original.reviewedSourceSha256,api: original.bindingIrSha256};
	for(const route of ["ordinary","reviewed"])
	{
		const selected=route==="reviewed",key=mode+"-"+route,root=await mkdtemp(join(tmpdir(),"watch-cursor-author-"));
		try
		{
			const src=join(root,"Watch"),out=join(root,"release"),handoff=join(dest,key);
			await mkdir(src);
			await copyFile("tests/fixtures/wit-cursor-io/Watch.lean",join(src,"Watch.lean"));
			await copyFile("tests/fixtures/wit-canonical-latches/lean-toolchain",join(src,"lean-toolchain"));
			await copyFile("LICENSE",join(src,"LICENSE"));
			await writeFile(join(src,"lakefile.toml"),'name = "watch"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Watch"\n');
			if(selected)await copyFile(review,join(src,"watch.binding-ir.json"));
			const config={
				schemaVersion: 1,modules: ["Watch"]
				, ...selected?{}:{exports: ["Watch.feed","Watch.business",counts]}
				, ...canonical?{}:{taskExports: [counts]}
				, asyncIterators: [{open: "Watch.feed",next: "Watch.pull",close: "Watch.close"},{open: "Watch.business",next: "Watch.businessPull",close: "Watch.businessClose"}]
				, targets: {"wit-wasi": {name: "watch",version: "1.0.0",...canonical?{asyncAbi: "canonical"}:{}}}
			};
			await writeFile(join(src,"lean-bridge.exports.json"),canonicalJson(config));
			const {sourceTreeSha256: tree}=await inspectLeanProject(src);assert.equal(tree,trees[mode][Number(selected)],key);
			await run(process.execPath,[join(candidate,"scripts/lean-bridge.mjs"),"build","--project",src,"--target","wit-wasi","--output",out,"--progress","none","--json"],{timeout: 1200000,maxBuffer: 4<<20});
			await retainPackageSetEvidence(out,handoff);
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
			const [pkg]=receipt.packages,[archive]=pkg.artifacts;
			assert.deepEqual([receipt.source.treeSha256,receipt.packages.length,pkg.name,pkg.profile,pkg.artifacts.length,pkg.requires,pkg.runtimeDelivery],
				[tree,1,"watch",profile,1,[],"embedded"]);
			assert.equal(receipt.profiles[0].bindingIrSha256,original.bindingIrSha256);
			rows[key]={tree,profile,archive: archive.sha256,receipt: result.receiptSha256};
			console.log(key+": "+archive.sha256);
		}
		finally
		{
			await rm(root,{recursive: true,force: true});
		}
	}
}
assert.equal(new Set(Object.values(rows).map(r=>r.archive)).size,4);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
await writeFile(join(dest,"author.json"),canonicalJson({candidate: revision,reviews,rows}),{flag: "wx"});
