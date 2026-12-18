/** @file Check that 96 real installations do not inflate case counts or hide a missing ABI. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {perlCorpusObservations,perlCorpusReceipts} from "../scripts/lib/successor-perl-observations.mjs";

const receipt=async suite=>{
	const p="docs/evidence/successor-c601940/"+suite+"-hosted.json";
	try
	{return JSON.parse(await readFile(new URL("../"+p,import.meta.url)));}
	catch(e)
	{if(e.code!=="ENOENT")throw e;return JSON.parse(execFileSync("git",["show","HEAD:"+p]));}
};
test("CPAN corpus qualifies observed positions once across ABIs, modes and overlapping suites",async()=>{
	const all=new Set();
	for(const suite of Object.keys(perlCorpusReceipts))
	{
		const r=await receipt(suite),ids=perlCorpusObservations(suite,r);
		assert.equal(ids.length,{"perl-callables": 152,"perl-collections": 50,"perl-structured-callables": 62}[suite]);
		for(const id of ids)all.add(id);
		const [key]=Object.keys(r.resolutions);delete r.resolutions[key];assert.throws(()=>perlCorpusObservations(suite,r));
	}
	assert.equal(all.size,256);
});
test("a field projection for the wrong build or a different hosted upload earns nothing",async()=>{
	const suite="perl-structured-callables",r=await receipt(suite);
	const swapped=structuredClone(r);swapped.projections[1].routes.reverse();assert.throws(()=>perlCorpusObservations(suite,swapped));
	r.hosted.upload=16600467263;assert.throws(()=>perlCorpusObservations(suite,r));
});
