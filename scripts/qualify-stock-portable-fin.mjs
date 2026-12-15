/** @file Replay eight independently produced route receipts, authenticating both repaired uploads and the original job log. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {pinnedStockFinUploads,qualifyStockFinPair} from "./lib/stock-portable-fin-evidence.mjs";
import {readHostedPortableFinUploads} from "./lib/repaired-portable-fin-uploads.mjs";
const [dir,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected INDEPENDENT_RECEIPT_DIRECTORY NEW_INDEX");
const read=async n=>{const raw=await readFile(join(dir,n)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));return v;};
const accepted=readHostedPortableFinUploads();assert.deepEqual(accepted,await pinnedStockFinUploads());
const suites={},ids=[],roots=new Set();for(const suite of ["language-fin","option-fin"])
{
	const auth=accepted[suite],controls=[],repairs=[];
	for(const route of ["ordinary","reviewed"])
	{
		controls.push(await read(suite+"-"+route+"-control.json"));
		const r=await read(suite+"-"+route+"-repair.json");repairs.push(r);assert.equal(r.comparison,auth.comparisons[route]);
	}
	const positions=await qualifyStockFinPair(suite,controls,repairs,auth,new Set(ids),roots);
	suites[suite]={auth,controls,repairs,positions};ids.push(...positions);
}
assert.equal(roots.size,16);assert.equal(ids.length,12);assert.notEqual(suites["language-fin"].auth.origin.upload.id,suites["option-fin"].auth.origin.upload.id);
assert.equal(suites["language-fin"].auth.origin.log,suites["option-fin"].auth.origin.log);
const bytes=canonicalJson({scope: "stock-installed-portable-bounded-callbacks",suites,positions: ids});await writeFile(out,bytes,{flag: "wx"});console.log(ids.length,"positions",sha256(bytes));
