/** Replay eight independently produced route receipts, authenticating both repaired uploads and the original job log. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {qualifyStockFinPair} from "./lib/stock-portable-fin-evidence.mjs";
import {portableFinOrigin} from "./lib/stock-portable-fin-origin.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected INDEPENDENT_RECEIPT_DIRECTORY NEW_INDEX");
const read=async n=>{const raw=await readFile(join(dir,n)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
const suites={},ids=[],roots=new Set();for(const suite of ["language-fin","option-fin"]){
	const {origin,events}=portableFinOrigin(suite,"ordinary",{run:49095244506,job:151020640734}),controls=[],repairs=[],comparisons={};
	for(const route of ["ordinary","reviewed"]){
		controls.push(await read(suite+"-"+route+"-control.json"));
		const r=await read(suite+"-"+route+"-repair.json");repairs.push(r);comparisons[route]=r.comparison;
		assert.equal(events.filter(e=>e===route+" candidate language Fin receipt "+r.comparison).length,1);
	}
	const auth={origin,comparisons},positions=await qualifyStockFinPair(suite,controls,repairs,auth,new Set(ids),roots);
	suites[suite]={auth,controls,repairs,positions};ids.push(...positions);
}
assert.equal(roots.size,16);assert.equal(ids.length,12);assert.notEqual(suites["language-fin"].auth.origin.upload.id,suites["option-fin"].auth.origin.upload.id);
assert.equal(suites["language-fin"].auth.origin.log,suites["option-fin"].auth.origin.log);
const bytes=canonicalJson({scope:"stock-installed-portable-bounded-callbacks",suites,positions:ids});await writeFile(out,bytes,{flag:"wx"});console.log(ids.length,"positions",sha256(bytes));
