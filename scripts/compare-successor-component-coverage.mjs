/** @file Intersect positive installed positions on both source libraries, then join only frozen deployment IDs owned by this bundle. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusLibraries} from "../tests/fixtures/type-corpus/cases.mjs";
import {oracleSelectionExpectations} from "./lib/candidate-component-oracle-cells.mjs";
import {oracleLibraries,oracleRoutes} from "./lib/candidate-oracle-handoff.mjs";
import {componentProduct} from "./lib/successor-component-oracle.mjs";
import {pairedOraclePositions} from "./lib/successor-oracle-intersection.mjs";

const [dir,output,mode,...more]=process.argv.slice(2);assert.ok(output&&!more.length&&(!mode||mode==="--replay"));
const cwd=fileURLToPath(new URL("..",import.meta.url)),verifier=mode?"a25744239d821616f143777b2261c50a1cdafbae":"3f1d9828cb21d6d1a34265362e6bce90501e9110",baseline="226b7fe8db2bfef130b0587bcfabd9b218e1f759";
const sources={},runs=new Set(),uploads=new Set(),paired=[],attributed=[];
for(const route of oracleRoutes)
{
	const matches=[];
	for(const lib of oracleLibraries)
	{
		const raw=await readFile(join(dir,lib+"-"+route+"-hosted.json")),r=JSON.parse(raw);
		assert.deepEqual([r.product,r.verifier,r.lib,r.route],[componentProduct,verifier,lib,route]);
		if(mode)assert.deepEqual([r.producer,r.original.run,r.hosted.run],["3f1d9828cb21d6d1a34265362e6bce90501e9110",48872208702,48873820878]);
		runs.add(r.hosted.run);assert.ok(!uploads.has(r.hosted.upload));uploads.add(r.hosted.upload);
		sources[lib+"/"+route]=sha256(raw);const l=corpusLibraries.find(x=>x.id===lib);
		assert.deepEqual(r.observedPositions,[...oracleSelectionExpectations(l).positive].map(s=>{
			const [host,shape,pos]=s.split("/");return [host,shape,route,pos].join("/");
		}).sort());
		assert.deepEqual(r.observedWitPositions,r.observedPositions.filter(x=>x.startsWith("wit-wasi/")));
		matches.push(new Set(r.observedPositions));
	}
	const common=pairedOraclePositions(matches[0],matches[1],route);paired.push(...common);
	const names=oracleLibraries.map(x=>"component-oracle-"+x+"-"+route);
	const w=JSON.parse(execFileSync(process.execPath,["scripts/candidate-release-gaps.mjs","--relocation-worklist",names[0]],{cwd,encoding: "utf8",maxBuffer: 16<<20}));
	assert.equal(w.candidate,baseline);assert.deepEqual(w.entry.receipts,names);
	for(const row of w.rows)
	{
		assert.ok(common.has(row.id),"Not observed by both source libraries: "+row.id);attributed.push(row.id);
	}
}
assert.equal(runs.size,1);assert.equal(uploads.size,4);assert.equal(new Set(attributed).size,attributed.length);
await writeFile(resolve(output),canonicalJson({product: componentProduct,verifier,baseline,run: [...runs][0],sources,paired: paired.sort(),attributed: attributed.sort()}),{flag: "wx"});
console.log(attributed.length+" primary frozen WIT deployment IDs; "+paired.length+" positive Composer/WIT positions witnessed by both source libraries");
