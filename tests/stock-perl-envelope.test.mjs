/** @file Test the unchanged recursive public outcomes and strict source-free consumer guard. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {perlProofConfigs} from "../scripts/lib/candidate-perl-proof.mjs";
import {checkStockPerlEnvelopeOutcomes} from "../scripts/lib/stock-perl-envelope-program.mjs";
import {perlEnvelopeCallers,perlEnvelopeObserver} from "../scripts/lib/stock-perl-envelope-installs.mjs";
const old=JSON.parse(readFileSync(new URL("../docs/evidence/candidate-226b7fe8/perl-recursive-envelope.json",import.meta.url)));
test("all source-pinned original results qualify without replacing the original public programs",()=>{
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const callers=perlEnvelopeCallers(route);for(const client of [old.records[route].originals.first,old.records[route].originals.second,old.records[route].fresh])for(const row of client.installs)
		{
			assert.ok(perlProofConfigs.includes(row.configuration));assert.deepEqual([row.caller,row.setup,row.probe],[callers.original,callers.setup,callers.boundary]);const values=[{outcome: row.cold.result},{outcome: row.cold.boundary}];assert.equal(checkStockPerlEnvelopeOutcomes(values,row.configuration),row.cold.result.checks);
			for(const edit of [v=>{v.pop();},v=>{v[0].outcome.checks--;},v=>{v[0].outcome.threaded=!v[0].outcome.threaded;},v=>{v[0].outcome.threadRejections++;},v=>{v[1].outcome.cycle="accepted";},v=>{v[1].outcome.nested=0;},v=>{v[1].outcome.recovered=1;},v=>{v[1].outcome.api="../LeanBridge/Recursive.pm";},v=>{v[1].outcome.runtime=v[1].outcome.api;}])
			{const bad=structuredClone(values);edit(bad);assert.throws(()=>checkStockPerlEnvelopeOutcomes(bad,row.configuration));}
		}
	}
});
test("the shared read-only observer preserves main and cannot replace unchanged setup, public outcomes or actual mapped providers",()=>{
	const observer=readFileSync(new URL("./fixtures/candidate-perl-direct-subtype/ObserveProviders.pm",import.meta.url)),program=readFileSync(new URL("../scripts/lib/stock-perl-envelope-program.mjs",import.meta.url),"utf8"),reinstall=readFileSync(new URL("../scripts/reinstall-perl-envelope.mjs",import.meta.url),"utf8");assert.equal(sha256(observer),perlEnvelopeObserver);assert.ok(program.includes('"-MObserveProviders="'));assert.ok(program.includes('assert.equal(r.stderr,"")'));assert.ok(program.includes('assert.equal(outcome[role],join(prefix,loaded.modules[name].path))'));assert.ok(program.includes('assert.deepEqual(await readFile(join(cwd,"fixture.pl")),setup)'));assert.ok(program.includes('await assert.rejects(lstat(root),{code: "ENOENT"})'));assert.ok(reinstall.includes('join(out+".parts",abi+".json")'));assert.ok(reinstall.includes('checkStockPerlEnvelopeReceipt(installed,opened,product,route)'));
});
