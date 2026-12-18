/** @file Preserve the complete eighteen-export wasm32 recursive author and both original ordinary/reviewed field callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {envelopePins,checkEnvelope} from "./candidate-recursive-envelope.mjs";
const hash=v=>sha256(canonicalJson(v));
export const zendEnvelopeSettings={npm: {name: "@lean-bridge-test/recursive-php-wasm",version: "1.0.0"},composer: {name: "lean-bridge-test/recursive-php-wasm",version: "1.0.0"}};
/** Read the complete already accepted original field receipt, not a rewritten subset model. */
export function zendEnvelopeHistory()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/zend-envelope.json",import.meta.url)),v=JSON.parse(raw);assert.equal(sha256(raw),"62ce1979830ae5c22a96d00dc68c90ce1537e5175dcfc1bfb0abe8f34f029e4d");assert.equal(raw.toString(),canonicalJson(v));return v;
}
/**
 * Materialize the original full wasm32 author, retaining both deliberate word-width substitutions and all eighteen exports.
 *
 * @param cwd - Actual current directory and clean immutable original/repaired SDK checkout.
 * @param product - Explicit original or repaired SDK revision.
 */
export async function zendEnvelopeInputs(cwd,product=corpusCandidate)
{
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(await realpath(cwd),await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd,maxBuffer: 16<<20}),load=p=>import(pathToFileURL(join(cwd,p)));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const sources={},history=zendEnvelopeHistory();for(const path of ["tests/fixtures/onboarding/npm-recursive/Recursive.lean","tests/fixtures/onboarding/npm-recursive/lakefile.toml","tests/fixtures/onboarding/npm-recursive/lean-toolchain",..."native-recursive-transport native-recursive-reviewed recursive-fixture recursive-carriers native-recursive-cpp native-recursive-gmp lake-workspace".split(" ").map(n=>"tests/helpers/"+n+".mjs")])
	{const raw=git("show","HEAD:"+path);assert.deepEqual(raw,await readFile(join(cwd,path)));sources[path]=sha256(raw);}const {nativeRecursiveSource}=await load("tests/helpers/native-recursive-transport.mjs"),{nativeRecursiveReviewedIr}=await load("tests/helpers/native-recursive-reviewed.mjs"),review=nativeRecursiveReviewedIr();assert.equal(hash(review),envelopePins.review);checkEnvelope(review);let source=await nativeRecursiveSource();for(const [before,after]of [["value == 18446744073709551615","value == 4294967295"],["value == -9223372036854775808","value == -2147483648"]])
	{assert.equal(source.split(before).length,2);source=source.replace(before,after);}for(const route of ["ordinary-source","reviewed-ir"])assert.equal(sha256(source),history.routes[route].source);sources["generated:Recursive.lean"]=sha256(source);const client={};for(const [name,pin]of [["consumer.php",history.caller],["installed.mjs",history.driver]])
	{const raw=await readFile(new URL("../../tests/fixtures/candidate-zend-envelope/"+name,import.meta.url));assert.equal(sha256(raw),pin);sources["verifier:candidate-zend-envelope/"+name]=pin;client[name]=raw;}
	/**
	 * Reconstruct the exact original configuration, including the independent review's own filename.
	 *
	 * @param route - Ordinary or independently reviewed author.
	 */
	const config=route=>{assert.ok(["ordinary-source","reviewed-ir"].includes(route));return {schemaVersion: 1,modules: ["Recursive"],...route==="reviewed-ir"?{}:{exports: review.declarations.map(d=>d.source.declaration)},targets: {"php-wasm": zendEnvelopeSettings}};};
	/**
	 * Preserve exact project bytes rather than translating the source to a narrower recursive-field example.
	 *
	 * @param root - New private author path.
	 * @param route - Original ordinary or reviewed author.
	 */
	async function configure(root,route)
	{
		const configuration=config(route),files={"Recursive.lean": source,"lean-toolchain": "leanprover/lean4:v4.32.2\n","lakefile.toml": 'name = "recursive"\nversion = "1.0.0"\n[[lean_lib]]\nname = "Recursive"\n',"lean-bridge.exports.json": canonicalJson(configuration),...route==="reviewed-ir"?{"reviewed.binding-ir.json": canonicalJson(review)}:{}};await mkdir(root);for(const [name,bytes]of Object.entries(files))await writeFile(join(root,name),bytes,{flag: "wx"});return configuration;
	}return {load,sources,review,source,client,config,configure,history};
}
