/** @file Build the direct resource callback with the original candidate compiler and fixture. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {ticketTrees} from "./lib/candidate-zend-ticket-reports.mjs";

const [checkout,directory,route,...extra]=process.argv.slice(2);
assert.ok(checkout && directory && ["ordinary","reviewed"].includes(route) && !extra.length);
const cwd=await realpath(checkout),root=await realpath(directory);
assert.deepEqual(await readdir(root),[]);
process.chdir(cwd);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding: "utf8"}).trim(),corpusCandidate);
assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"]).length,0);
const load=n=>import(pathToFileURL(join(cwd,n)));
const {prepareStagedQuoteProject,checkTicketExchangePositions}=await load("tests/helpers/staged-quote-project.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {readVerifiedPhpWasmCopiedPackageSet}=await load("src/release/php-wasm-copied-package.mjs");
const project=join(root,"project"),release=join(root,"release");
await mkdir(project);
await prepareStagedQuoteProject(project,route,"php-wasm",{ticketExchange: true});
const source=sha256(await readFile(join(project,"Owned.lean")));
assert.equal(source,"fdb8e52e99f89ccd512c93d60c3d37f1aefe75c66454e55cb6ceb345db655d92");
const tree=(await inspectLeanProject(project)).sourceTreeSha256;
assert.equal(tree,ticketTrees[route]);
if(route==="reviewed")
{
	const ir=await readFile(join(project,"api.binding-ir.json"));
	assert.equal(sha256(ir),"76a1c0991918e86e8b4d81760a71306c10ace3d322b0af22c6b4290d0e7c2241");
	checkTicketExchangePositions(JSON.parse(ir));
}
await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: ["php-wasm"],environment: process.env,cache: {policy: "off",directory: null}});
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});
const {model}=await readVerifiedPhpWasmCopiedPackageSet(join(release,"packages/php-wasm"));
assert.equal(tree,receipt.source.treeSha256);checkTicketExchangePositions(model.bindingIr);
assert.deepEqual([model.schemaVersion,model.profile,model.pointerBits,model.exports.length],[7,"php-wasm-copied-v1",32,10]);
const archives=Object.fromEntries(receipt.packages.map(p=>{
	assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm","php-wasm-copied-v1",1]);return [p.role,p.artifacts[0].sha256];
}));
assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
await writeFile(join(root,"build.json"),canonicalJson({candidate: corpusCandidate,route,tree,source,receipt: result.receiptSha256,archives}),{flag: "wx"});
console.log(route+": "+result.receiptSha256);
