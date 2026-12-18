/** @file Guard public field placement and compile the downstream callers without any Lean build. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile,mkdir,mkdtemp,readFile,rm,writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateJavaScriptPackage } from "../../src/backends/javascript/generate.mjs";
import { checkFieldCalls,checkJsFieldComparisons,inspectFieldPositions } from "../../scripts/lib/candidate-npm-field-positions.mjs";
import { corpusCandidate } from "../../scripts/lib/candidate-npm-corpus.mjs";
import { addNpmFieldCells } from "../../scripts/lib/candidate-npm-field-ledger.mjs";
import { sha256 } from "../../src/capsule/node.mjs";
import { listReviewedIr } from "./list-fixture.mjs";
import { compoundReviewedIr } from "./compound-fixture.mjs";
import { aliasReviewedIr } from "./alias-fixture.mjs";
import { variantReviewedIr } from "./variant-fixture.mjs";
import { recursiveReviewedIr } from "./recursive-fixture.mjs";

const fixtures = {lists: listReviewedIr,compounds: compoundReviewedIr,aliases: aliasReviewedIr,variants: variantReviewedIr,recursive: recursiveReviewedIr};

test("npm field ledger covers exactly seven fields per route per host and rejects a substituted strict observation",async()=>{
	const dir=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url), raw=new Map();
	for(const k of ["ledger","npm-field-corpus","npm-field-typescript","npm-field-reports"])
		raw.set(k,await readFile(new URL(k+".json",dir)));
	const read=k=>raw.get(k), ledger=JSON.parse(read("ledger")), exact=new Map();
	addNpmFieldCells(exact,ledger,read); assert.equal(exact.size,70);
	for(const host of ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"])
		for(const path of ["ordinary-source","reviewed-ir"])
			for(const shape of ["list","option","result","tuple","alias","variant","recursive"])
				assert.ok(exact.has([host,shape,path,"field"].join("/")));
	const key="npm-field-typescript";
	for(const edit of [t=>{t.results.lists[0].component=t.results.compounds[0].component;},t=>{t.results.variants[0].result[0].recovered=false;},t=>t.results.aliases.pop()])
	{
		const t=JSON.parse(read(key)); edit(t); const bytes=Buffer.from(JSON.stringify(t));
		assert.throws(()=>addNpmFieldCells(new Map(),{...ledger,npmFields: {...ledger.npmFields,[key]: sha256(bytes)}},k=>k===key ? bytes : read(k)));
	}
});

test("the original JS client must compare the field output; mentioning a type or passing a strict TS client is not sufficient",()=>{
	for(const [pkg,caller,method] of [["lists","list","transform"],["compounds","compound","transform"],["aliases","alias","packet"],["variants","variant","nested"],["recursive","recursive","envelope"]])
	{
		const source=execFileSync("git",["show",corpusCandidate+":tests/fixtures/"+caller+"-consumers/npm.mjs"],{encoding: "utf8"});
		checkJsFieldComparisons(pkg,source);
		assert.throws(()=>checkJsFieldComparisons(pkg,source.replaceAll("equal(api."+method+"(","ignore(api."+method+"(")),/Missing installed/u);
	}
});

test("field observations require the named member, its real type and the public entry point for that record",()=>{
	let count = 0;
	for(const [pkg,make] of Object.entries(fixtures))
	{
		const fields = inspectFieldPositions(pkg,make()); count+=fields.length;
		const result = fields.map(({shape,field,method})=>({shape,field,method,valid: 2,rejected: true,recovered: true}));
		checkFieldCalls(pkg,result);
		for(const edit of [r=>{r[0].valid=1;},r=>{r[0].rejected=false;},r=>{r[0].field="fake";}])
		{
			const wrong=structuredClone(result); edit(wrong); assert.throws(()=>checkFieldCalls(pkg,wrong));
		}
		for(const f of fields)
		{
			const ir = make(), rec = ir.types.find(t=>t.id===f.record);
			rec.fields.find(x=>x.name===f.field).type = {kind: "primitive",name: "uint32"};
			assert.throws(()=>inspectFieldPositions(pkg,ir));
			const other = make(); other.declarations.find(d=>d.name===f.method).result.type = {kind: "primitive",name: "unit"};
			assert.throws(()=>inspectFieldPositions(pkg,other));
		}
	}
	assert.equal(count,7);
});

test("all five strict TS callers compile against the reviewed declarations; preflight never grants runtime credit",async t=>{
	const root = await mkdtemp(join(tmpdir(),"lb-field-preflight-"));
	t.after(()=>rm(root,{recursive: true,force: true}));
	const files = new URL("../fixtures/candidate-npm-consumers/",import.meta.url);
	await writeFile(join(root,"package.json"),'{"type":"module","private":true}');
	await copyFile(new URL("field-check.ts",files),join(root,"field-check.ts"));
	for(const [pkg,make] of Object.entries(fixtures))
	{
		const target = join(root,"node_modules",pkg); await mkdir(target,{recursive: true});
		await writeFile(join(target,"package.json"),JSON.stringify({name: pkg,type: "module",exports: {".": {types: "./index.d.ts"}}}));
		await writeFile(join(target,"index.d.ts"),generateJavaScriptPackage(make())["index.d.ts"]);
		await writeFile(join(root,pkg+".ts"),await readFile(new URL(pkg+".ts",files)));
	}
	await writeFile(join(root,"tsconfig.json"),JSON.stringify({compilerOptions: {strict: true,noEmit: true,skipLibCheck: false,types: [],lib: ["ES2022","DOM","ESNext.Disposable"],target: "ES2022",module: "NodeNext"}}));
	execFileSync(process.execPath,[createRequire(import.meta.url).resolve("typescript/lib/tsc"),"--project","tsconfig.json"],{cwd: root,stdio: "inherit",timeout: 90000});
});
