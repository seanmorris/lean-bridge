/** @file Attribute the exact stock native caller positions without counting another language or a compiler-only rejection. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {oracleLibraries,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {corpusLibraries,corpusCases,corpusHostCase} from "../tests/fixtures/type-corpus/cases.mjs";
import {corpusCaseSupported} from "../tests/helpers/type-corpus.mjs";
import {pairedOraclePositions} from "./lib/successor-oracle-intersection.mjs";

const [dir,dest,...more]=process.argv.slice(2);assert.ok(dest && !more.length,"Expected verified upload receipts and new output");
const product="c601940973e36c37c08b118f29538180f435b2ae",verifier="5aacc062c03e49ce9e27353113e48e0623754a48",run=48869299929;
const cwd=fileURLToPath(new URL("..",import.meta.url)),work=JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--relocation-worklist","native-oracle-corpus"],{cwd,encoding: "utf8",maxBuffer: 16<<20}));
assert.equal(work.candidate,"226b7fe8db2bfef130b0587bcfabd9b218e1f759");assert.deepEqual(work.entry.receipts,["native-oracle-corpus"]);
const inputs={},witnessed=new Set(),uploads=new Set(),routes={},selections=new Map();
for(const library of oracleLibraries)for(const route of oracleRoutes)
{
	const raw=await readFile(join(dir,library+"-"+route+"-hosted.json")),r=JSON.parse(raw),id=library+"/"+route;
	assert.deepEqual([r.product,r.verifier,r.hosted.run,r.library,r.route],[product,verifier,run,library,route]);
	assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);inputs[id]=sha256(raw);
	assert.ok(r.observedPositions.length && r.observedPositions.length===new Set(r.observedPositions).size);
	assert.deepEqual(Object.keys(r.native).sort(),["c","cpp"]);
	const positive=new Set(),l=corpusLibraries.find(x=>x.id===library);
	for(const profile of ["c","cpp"])for(const c of corpusCases(l))
	{
		if(!corpusCaseSupported(l,c,profile) || corpusHostCase(c,profile).expectation.kind!=="lean-oracle")continue;
		for(const claim of c.coverage)for(const pos of claim.positions)positive.add([profile,claim.shape,route,pos].join("/"));
	}
	assert.deepEqual(r.observedPositions,[...positive].sort());selections.set(id,positive);
	routes[id]=r.observedPositions.length;
}
for(const route of oracleRoutes)
	for(const pos of pairedOraclePositions(selections.get("shop/"+route),selections.get("telemetry/"+route),route))witnessed.add(pos);
const attributed=work.rows.map(x=>x.id).sort();assert.equal(new Set(attributed).size,attributed.length);
for(const id of attributed)assert.ok(witnessed.has(id),"Missing concrete installed witness: "+id);
await writeFile(resolve(dest),canonicalJson({baseline: work.candidate,successor: product,run,inputs,routes,attributed,observedPositions: witnessed.size}),{flag: "wx"});
console.log(attributed.length+" primary frozen deployment IDs witnessed; "+witnessed.size+" distinct observed native positions");
