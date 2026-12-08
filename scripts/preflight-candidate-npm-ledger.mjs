/** @file Validate both independent author trees and replay original, not newly qualified, Ledger installations. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../src/capsule/node.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {ledgerReviewDigest,prepareLedgerAuthor} from "./lib/candidate-npm-ledger-author.mjs";

const [checkout,originals,...extra]=process.argv.slice(2);assert.ok(checkout && !extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=p=>import(pathToFileURL(join(cwd,p)).href);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const root=await mkdtemp(join(tmpdir(),"lb-ledger-preflight-"));
try
{
	for(const route of ["ordinary","reviewed"])
	{
		const tree=await prepareLedgerAuthor(cwd,join(root,route),route,inspectLeanProject);
		console.log(route+": verified author tree "+tree);
		if(!originals) continue;
		const handoff=await realpath(join(originals,route,"packages/npm")),consumer=join(root,route+"-install");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		const baseline="docs/evidence/npm-synchronous-io-delivery-20261126/"+route;
		const recorded=JSON.parse(git("show",corpusCandidate+":"+baseline+".json"));
		assert.deepEqual(receipt,JSON.parse(git("show",corpusCandidate+":"+baseline+".package-set.json")));assert.equal(receipt.source.treeSha256,tree);
		assert.equal(result.receiptSha256,recorded.packageSetSha256);
		const archive=receipt.packages.find(p=>p.role==="component").artifacts[0],bytes=await readFile(join(handoff,archive.path));
		assert.equal(sha256(bytes),archive.sha256);const files=readClosedPackageTarGz(bytes,{root: "package",maxInput: 1<<20,maxBytes: 2<<20});
		assert.equal(files.has("metadata/review.binding-ir.json"),route==="reviewed");
		if(route==="reviewed") assert.equal(sha256(files.get("metadata/review.binding-ir.json")),ledgerReviewDigest);
		await mkdir(consumer);await writeFile(join(consumer,"package.json"),'{"private":true,"type":"module"}');
		const run=(dir,args)=>execFileSync(process.execPath,args,{cwd: dir,encoding: "utf8",env: {PATH: dirname(process.execPath),HOME: root,LC_ALL: "C",npm_config_userconfig: "/dev/null",npm_config_update_notifier: "false"}});
		const npm=await realpath(join(dirname(process.execPath),"npm"));
		run(consumer,[npm,"install","--offline","--ignore-scripts","--no-audit","--no-fund","--cache",join(root,route+"-cache"),...receipt.packages.map(p=>join(handoff,p.artifacts[0].path))]);
		const calls=git("show",corpusCandidate+":tests/helpers/javascript-wasm-io-calls.mjs");
		assert.equal(sha256(calls),recorded.sources["calls.mjs"]);await writeFile(join(consumer,"calls.mjs"),calls);
		await writeFile(join(consumer,"run.mjs"),'import * as api from "@example/ledger-io";import {exercise} from "./calls.mjs";console.log(JSON.stringify(exercise(api)));');
		const want={checks: 45,scalarKinds: 19,counter: 3};assert.deepEqual(recorded.node,want);
		assert.deepEqual(JSON.parse(run(consumer,["run.mjs"])),want);const moved=consumer+"-moved";await rename(consumer,moved);
		assert.deepEqual(JSON.parse(run(moved,["run.mjs"])),want);
		console.log(route+": 45 historical public checks before and after relocation (not candidate credit)");
	}
}
finally
{await rm(root,{recursive: true});}
