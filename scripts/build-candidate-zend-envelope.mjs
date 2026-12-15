/** @file Build the original 18-operation recursive PHP-Wasm project and identify its shipped tree field. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkEnvelope,envelopePins} from "./lib/candidate-recursive-envelope.mjs";

const [checkout,directory,route,...extra]=process.argv.slice(2);
assert.ok(checkout && directory && ["ordinary-source","reviewed-ir"].includes(route) && !extra.length);
const candidate=await realpath(checkout),root=await realpath(directory);
process.chdir(candidate);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding: "utf8"}).trim(),corpusCandidate);
assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"]).length,0);
const load=n=>import(pathToFileURL(join(candidate,n)));
const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs");
const {nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs");
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {readVerifiedPhpWasmCopiedPackageSet}=await load("src/release/php-wasm-copied-package.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const project=join(root,"project"),output=join(root,"release"),reviewed=route==="reviewed-ir";
const review=nativeRecursiveReviewedIr(),reviewSha=sha256(canonicalJson(review));
assert.equal(reviewSha,envelopePins.review);checkEnvelope(review);
// These are the two target-width literals used by the frozen wasm32 author fixture.
let source=await nativeRecursiveSource();
for(const [before,after] of [["value == 18446744073709551615","value == 4294967295"],["value == -9223372036854775808","value == -2147483648"]])
{
	assert.equal(source.split(before).length,2);source=source.replace(before,after);
}
const cfg={
	schemaVersion: 1
	, modules: ["Recursive"]
	, ...reviewed?{}:{exports: review.declarations.map(d=>d.source.declaration)}
	, targets: {"php-wasm": {npm: {name: "@lean-bridge-test/recursive-php-wasm",version: "1.0.0"},composer: {name: "lean-bridge-test/recursive-php-wasm",version: "1.0.0"}}}
};
await mkdir(project);
const files={
	"Recursive.lean": source
	, "lean-toolchain": "leanprover/lean4:v4.32.2\n"
	, "lakefile.toml": 'name = "recursive"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Recursive"\n'
	, "lean-bridge.exports.json": canonicalJson(cfg)
	, ...reviewed?{"reviewed.binding-ir.json": canonicalJson(review)}:{}
};
for(const [n,b] of Object.entries(files))await writeFile(join(project,n),b,{flag: "wx"});
await buildCanonicalProject({projectRoot: project,outputRoot: output,targets: ["php-wasm"]})
	.catch(error=>{console.error(error.details);throw error;});
for(const [n,b] of Object.entries(files))assert.equal(await readFile(join(project,n),"utf8"),b);
const {model,receipt: compiled}=await readVerifiedPhpWasmCopiedPackageSet(join(output,"packages/php-wasm"));
const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(output,"package-set-receipt.json")});
assert.deepEqual([model.profile,model.pointerBits,model.schemaVersion,model.exports.length],["php-wasm-copied-v1",32,reviewed?5:4,18]);
assert.ok(compiled.copiedGraph);const sites=checkEnvelope(model.bindingIr);
assert.equal(model.exports.filter(e=>e.name==="Recursive.envelope").length,1);
const archives=Object.fromEntries(receipt.packages.map(pkg=>{
	assert.equal(pkg.target,"php-wasm");assert.equal(pkg.artifacts.length,1);
	return [pkg.role,pkg.artifacts[0].sha256];
}));
assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
const summary={
	candidate: corpusCandidate
	, route
	, sites
	, source: sha256(source)
	, review: reviewed?reviewSha:null
	, tree: receipt.source.treeSha256,receipt: result.receiptSha256,archives
};
await writeFile(join(root,"build.json"),canonicalJson(summary),{flag: "wx"});console.log(route,result.receiptSha256);
