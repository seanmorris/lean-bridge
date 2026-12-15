/** @file Direct Subtype parameters run a selected constructor; Lean-produced results project to their base value. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,readdir,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";

const host="php-wasm";
export const zendSubtypeSettings={[host]: {npm: {name: "lean-bridge-subtypes-wasm",version: "1.0.0"},composer: {name: "lean-bridge-subtypes/wasm",version: "1.0.0"}}};
export const zendSubtypePins={
	sources: "9a421edc1340723fa270460492e35a66e50f630f0221c64908d9862d2540aeda"
	, reviewSha: "9181ac7f75dff4cfc257b4e4878e71176211efebd3e9ac22d23d1354de8a603c"
	, trees: {"ordinary-source": "a5ef6f2c615543e5bcb09aea53da33fa3ed435993857b1047f09ca4c08aa3679","reviewed-ir": "88aad8d8c048d26516760fd4f17ca42d2b60670c399daabadc8ca0076363ef81"}};
const results={original: "subtype-ok:2024\n",boundary: "subtype-boundaries:9\n"};
/**
 * Validate Subtype boundary observations from PHP-Wasm executions.
 *
 * @param id - Identifier of the selected test suite.
 * @param executions - Recorded downstream application runs.
 */
export function checkZendSubtypeExecutions(id,executions)
{
	assert.ok(Object.hasOwn(results,id));assert.deepEqual(executions.map(e=>e.at).sort(),zendFinTuples);
	for(const e of executions)assert.deepEqual(e.observation,{output: results[id],word_bits: 32,php: "8.4.1"});
}
/**
 * Verify public Subtype declarations against their required refinements.
 *
 * @param ir - Public binding IR for this author route.
 * @param refinements - Selected Subtype constraints.
 */
export function zendSubtypeDeclarations(ir,refinements)
{
	const items=ir.declarations.map(d=>[d.source.extensions["lean-lang.org/specialization"]?.name??d.source.declaration,d.source.extensions["lean-lang.org/refinements"]]);
	assert.equal(items.length,12);const sites=Object.fromEntries(items);assert.deepEqual(sites,refinements);
	const projected={kind: "subtype",constructor: null};
	assert.deepEqual(sites["Subtypes.half"],{parameters: [{kind: "subtype",constructor: "Subtypes.checkedEven"}],result: null});
	assert.deepEqual(sites["Subtypes.pad"],{parameters: [null],result: projected});
	assert.deepEqual(sites["Subtypes.zeroEven"],{parameters: [],result: projected});
	for(const [name,constructor] of [["firstEven","checkedEven"],["secondEven","normalizedEven"]])
		assert.deepEqual(sites["Subtypes."+name],{parameters: [{kind: "subtype",constructor: "Subtypes."+constructor}],result: projected});
	return sites;
}
/**
 * Match the shipped Subtype model to the selected author inputs.
 *
 * @param model - Binding model emitted for this route.
 * @param sites - Public call sites exercised by the client.
 * @param inputs - Pinned source files and tool inputs.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
export function checkShippedZendSubtypeModel(model,sites,inputs,route)
{
	assert.equal(model.profile,"php-wasm-copied-v1");assert.equal(model.pointerBits,32);
	assert.equal(model.exports.length,12);assert.deepEqual(Object.fromEntries(model.exports.map(e=>[e.name,e.refinements])),sites);
	assert.equal(model.sourceIdentity.exportConfigurationSource,canonicalJson(inputs.config(route)));
	assert.deepEqual(model.sourceIdentity.modules.filter(s=>s.module==="Subtypes").map(s=>s.source.sha256),[inputs.sources["generated:Subtypes.lean"]]);
}
/**
 * Preserve the full independently reviewed original Subtype author and all unchanged public programs.
 *
 * @param cwd - Clean immutable compiler checkout, also the actual current directory.
 * @param product - Explicit original or repaired compiler revision.
 */
export async function zendSubtypeInputs(cwd,product=corpusCandidate)
{
	assert.equal(await realpath(cwd),await realpath(process.cwd()));
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const base="tests/fixtures/onboarding/native-subtype",files=["LICENSE","Subtypes.lean","lakefile.toml","lean-toolchain","package.json"];
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",base).toString().trim().split("\n"),files.map(f=>base+"/"+f));
	const sources={},original={};
	const check=async p=>{const b=await readFile(join(cwd,p));assert.deepEqual(b,git("show","HEAD:"+p));sources[p]=sha256(b);return b;};
	for(const name of files)original[name]=await check(base+"/"+name);
	for(const name of [
		"php-wasm-subtype-fixture"
		, "php-wasm-fin-fixtures"
		, "native-subtype-install"
		, "reviewed-subtype-installed-fixture"
		, "reviewed-subtype-fixture"

		, "type-corpus-reviewed-ir"
		, "type-corpus-php-wasm-install"
		, "type-corpus-php-wasm-browser"
		, "type-corpus-php-wasm-evidence"])await check("tests/helpers/"+name+".mjs");
	await check("tests/fixtures/subtype-consumers/php-native.php");await check("tests/fixtures/type-corpus/consumers/php-wasm.mjs");
	const {phpWasmSubtypeFixture}=await load("tests/helpers/php-wasm-subtype-fixture.mjs"),{reviewedSubtypeInstalledSource}=await load("tests/helpers/reviewed-subtype-installed-fixture.mjs");
	const cleanup=[];try
	{
		const f=await phpWasmSubtypeFixture({after: fn=>cleanup.push(fn)});assert.deepEqual(await readdir(f.root).then(fs=>fs.sort()),files);
		const project={};for(const name of files)
		{const b=await readFile(join(f.root,name));assert.deepEqual(b,name==="Subtypes.lean"?Buffer.concat([original[name],Buffer.from(reviewedSubtypeInstalledSource)]):original[name]);project[name]=b;}
		assert.deepEqual(f.settings,zendSubtypeSettings[host]);assert.equal(f.module,"Subtypes");
		const source=await readFile(f.consumer),review=f.review(),refinements=f.refinements;zendSubtypeDeclarations(review,refinements);
		assert.equal((source.toString().match(/^check\(/gmu)??[]).length,24);
		const bounds=await readFile(new URL("../../tests/fixtures/candidate-zend-subtype/bounds.php",import.meta.url));
		sources["generated:Subtypes.lean"]=sha256(project["Subtypes.lean"]);sources["generated:consumer.php"]=sha256(source);sources["verifier:bounds.php"]=sha256(bounds);
		const {request}=await (await load("tests/helpers/php-wasm-fin-fixtures.mjs")).phpWasmFinCaller(f);
		const config=route=>{
			assert.ok(["ordinary-source","reviewed-ir"].includes(route));return {
				schemaVersion: 1,modules: ["Subtypes"],targets: zendSubtypeSettings
				,
				...route==="reviewed-ir"?{}:{exports: f.exports,contracts: f.contracts,specializations: f.specializations}};
		};
		const configure=async(root,route)=>{
			const cfg=config(route);await mkdir(root);
			for(const [n,b] of Object.entries(project))await writeFile(join(root,n),b,{flag: "wx"});
			await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
			if(route==="reviewed-ir")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return cfg;
		};
		return {load,sources,review,client: {[host]: source},bounds: {[host]: bounds},refinements,config,configure,request};
	}finally
	{for(const fn of cleanup.reverse())await fn();}
}
