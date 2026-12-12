/** @file Bind both CPAN Tariff distributions to their source, independent builds, and original installed callers. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {sha256} from "../../src/capsule/node.mjs";
import {successorPerlTariffPositions} from "./successor-perl-tariff.mjs";
/** Load the authenticated earlier four-ABI/two-mode contract without granting it any repaired credit. */
export async function perlTariffControl()
{
	const b=await readFile(new URL("../../docs/evidence/successor-c601940/perl-tariff-hosted.json",import.meta.url));
	assert.equal(sha256(b),"036e6155c2f59ba58259f91349dec6a0762473401c984edfa7f1943d38a3f752");
	const r=JSON.parse(b);assert.equal(successorPerlTariffPositions(r).length,24);return r;
}
/**
 * Check four independent compiler invocations before considering any CPAN install traces.
 *
 * @param captures - Actual physical source and output paths (hashed), plus compiler options and artifacts.
 * @param facts - Authenticated contents of the real handoffs, one per pass and author route.
 */
export function checkPerlTariffBuilds(captures,facts)
{
	assert.deepEqual(facts.first,facts.second);
	const order=["first","second"].flatMap(pass=>["ordinary","reviewed"].map(route=>[pass,route]));
	assert.deepEqual(captures.map(c=>[c.pass,c.route]),order);const roots=new Set();
	for(const c of captures)
	{
		for(const p of [c.author,c.output])
		{assert.match(p,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(p),"reused CPAN build directory");roots.add(p);}
		const f=facts[c.pass][c.route];assert.deepEqual(c.identity,f.identity);
		assert.deepEqual([c.targets,c.cache,c.receipt,c.component,c.runtime],[["cpan"],{policy:"off",directory:null},f.receipt,f.packages.component.archive,f.packages.runtime.archive]);
	}
	return [...roots];
}
