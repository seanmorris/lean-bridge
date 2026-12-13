/** @file Regressions for Perl signature evidence ledgers and stock release installs. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPerlSignatureCells,perlSignatureKeys} from "../../scripts/lib/candidate-perl-signature-cells.mjs";
import {checkStockPerlSignatureInstalls} from "../../scripts/lib/stock-perl-signature-installs.mjs";
const repairEvidence=new URL("../../docs/evidence/package-repair-f3376a0/",import.meta.url);
const readRepair=name=>readFileSync(new URL(name,repairEvidence));
test("stock CPAN clients reproduce all three repaired signature releases without double-crediting repeated ABI/mode runs",async()=>{
	assert.deepEqual(await checkStockPerlSignatureInstalls(readRepair),
		{receipts: 12,products: 2,installedRunsPerProduct: 48,relocatedRunsPerProduct: 48,duplicatePositions: 10});
	const bytes=readRepair("perl-signatures-stock-defaults-ordinary-repair.json"),bad=Buffer.from(bytes);
	bad[bad.length-2]^=1;
	await assert.rejects(()=>checkStockPerlSignatureInstalls(name=>name==="perl-signatures-stock-defaults-ordinary-repair.json"?bad:readRepair(name)));
});
const read=name=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));
test("three CPAN receipts qualify exactly ten signature cells; a late collision cannot credit earlier suites",()=>{
	const ledger=JSON.parse(read("ledger")),m=new Map(),want=["optional-parameter","dependent","generic","implicit","instance"].flatMap(s=>["ordinary-source","reviewed-ir"].map(r=>"perl/"+s+"/"+r+"/signature"));
	assert.equal(addPerlSignatureCells(m,{},()=>assert.fail()),0);assert.equal(addPerlSignatureCells(m,ledger,read),10);
	assert.deepEqual([...m.keys()].sort(),want.sort());
	const key="perl/instance/reviewed-ir/signature",collision=new Map([[key,"prior"]]);assert.throws(()=>addPerlSignatureCells(collision,ledger,read));assert.deepEqual([...collision],[[key,"prior"]]);
	const subset={...ledger};delete subset.cpanDefaultsSignature;delete subset.cpanDependentSignature;
	assert.equal(addPerlSignatureCells(new Map(),subset,read),6);
});
for(const [id,pin] of [["defaults","cpanDefaultsSignature"],["dependent","cpanDependentSignature"],["specializations","cpanFiniteSignatures"]]){
	test(id+" rejects a substituted Perl executable, mismatched ABI, missing release and rehashed evidence",()=>{
		const name="cpan-"+id,ledger=JSON.parse(read("ledger"));
		for(const change of [
			r=>{const x=r.routes["ordinary-source"].trials.first.clients.perl.installs;x[0].interpreter.executableSha256=x[2].interpreter.executableSha256;},
			r=>{const x=r.routes["reviewed-ir"].packages.runtime.prebuilt;x[0].abi={...x[1].abi};},
			r=>{delete r.routes["ordinary-source"].trials.second;},
			r=>{r.hosted.uploads["reviewed-ir"].id=r.hosted.uploads["ordinary-source"].id;},
			r=>{r.routes["ordinary-source"].trials.second.clients.perl.installs[0].relocated.pop();}
		]){const r=JSON.parse(read(name));change(r);assert.throws(()=>perlSignatureKeys(r,id));}
		const x=JSON.parse(read(name));x.log="a".repeat(64);const b=Buffer.from(canonicalJson(x)),cells=new Map();
		assert.throws(()=>addPerlSignatureCells(cells,{...ledger,[pin]:{...ledger[pin],sha256:sha256(b),log:x.log}},n=>n===name?b:read(n)));assert.equal(cells.size,0);
	});
}
