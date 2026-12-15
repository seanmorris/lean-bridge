/** @file Count the Tariff callable and Ticket positions once per Perl author route. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {addPerlTariffCells,perlTariffKeys} from "../../scripts/lib/candidate-perl-tariff-cells.mjs";
const root=new URL("../../docs/evidence/candidate-226b7fe8/",import.meta.url),read=n=>readFileSync(new URL(n+".json",root));
test("Perl Tariff contributes ten installed callable and Ticket cases per route and rejects double counting",()=>{
	const exact=new Map(),ledger=JSON.parse(read("ledger"));assert.equal(addPerlTariffCells(exact,ledger,read),20);
	for(const route of ["ordinary-source","reviewed-ir"])
{
		for(const [shape,pos] of [["callback","result"],["closure","parameter"],["callback","field"],["resource","callback-result"]])assert.ok(exact.has(["perl",shape,route,pos].join("/")));
		for(const [shape,pos] of [["host-object","field"],["resource","field"],["closure","signature"]])assert.ok(!exact.has(["perl",shape,route,pos].join("/")));
}
	assert.throws(()=>addPerlTariffCells(exact,ledger,read));assert.throws(()=>addPerlTariffCells(new Map(),ledger,n=>Buffer.concat([read(n),Buffer.from("\n")])));
});
test("removing a build, swapping XS modes, reusing an archive or losing the callback type invalidates the Tariff receipt",()=>{
	for(const mutate of [
		x=>x.observations.pop()
		, x=>{x.observations[7].traces.runtime.operation="prebuilt-xs";}

		, x=>{x.observations[0].traces.component.archive=x.facts.reviewed.packages.component.archive;}
		, x=>{x.observations[2].interpreter=x.observations[0].interpreter;}
		, x=>{x.facts.ordinary.detail.sites.incoming.closure=x.facts.ordinary.detail.sites.ticket;}
		, x=>{delete x.hosted.uploads["second-reviewed"];}]){const r=JSON.parse(read("perl-tariff"));mutate(r);assert.throws(()=>perlTariffKeys(r));}
});
