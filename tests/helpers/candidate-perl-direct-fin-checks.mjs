/** @file One accepted Fin profile, not one credit per ABI, fallback-mode or public assertion. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {addPerlDirectFinCells} from "../../scripts/lib/candidate-perl-direct-fin-cells.mjs";
const read=n=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+n+".json",import.meta.url));
test("four ABIs, two CPAN install modes, both author routes and relocations grant only the four exact direct Perl positions",()=>{
	const ledger=JSON.parse(read("ledger")),exact=new Map(),want=[];for(const r of ["ordinary-source","reviewed-ir"])for(const p of ["parameter","result"])want.push("perl/fin/"+r+"/"+p);
	assert.equal(addPerlDirectFinCells(exact,ledger,read),4);assert.deepEqual([...exact.keys()].sort(),want.sort());assert.throws(()=>addPerlDirectFinCells(exact,ledger,read));
});
test("the CPAN gate rejects reused ABI/mode installs, different XS/runtime payloads and fabricated relocated outputs atomically",()=>{
	const ledger=JSON.parse(read("ledger")),base=JSON.parse(read("perl-direct-fin"));
	for(const edit of [v=>{v.originals[0].clients.perl.installs.pop();},v=>{v.originals[1].clients.perl.installs[1]=v.originals[1].clients.perl.installs[0];},
		v=>{v.originals[1].clients.perl.installs[3].relocated.pop();},v=>{v.originals[0].clients.perl.installs[7].interpreter.executableSha256="0".repeat(64);},
		v=>{v.originals[1].clients.perl.installs[0].traces.component.operation="generated-xs-only";},v=>{v.packages.component.xs=v.packages.component.module;},
		v=>{v.packages.runtime.prebuilt.pop();},v=>{v.release.archives.component=v.release.archives.runtime;}])
	{
		const r=structuredClone(base);edit(r.routes["ordinary-source"]);const exact=new Map(),raw=Buffer.from(canonicalJson(r));
		assert.throws(()=>addPerlDirectFinCells(exact,{...ledger,perlDirectFin: {...ledger.perlDirectFin,receipt: sha256(raw)}},()=>raw));assert.equal(exact.size,0);
	}
});
