/** @file Tariff needs its own source, runtime, compiler calls and clean installations on every supported ABI. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkPerlTariffBuilds,perlTariffControl,repairedTariffPositions} from "../scripts/lib/repaired-perl-tariff.mjs";
test("the authenticated Tariff authors cannot share a build directory or substitute a sibling CPAN archive",async ()=>{
	const prior=await perlTariffControl(),facts={first: prior.facts,second: prior.facts};
	const calls=["first","second"].flatMap(pass=>["ordinary","reviewed"].map(route=>{
		const {identity,receipt,packages}=prior.facts[route];return {
			pass
			, route
			, identity
			, receipt
			, cache: {policy: "off",directory: null}
			, targets: ["cpan"]
			, author: sha256(pass+route+"author")
			, output: sha256(pass+route+"output")
			, component: packages.component.archive
			, runtime: packages.runtime.archive};
	}));
	const check=xs=>checkPerlTariffBuilds(xs,facts);assert.equal(check(calls).length,8);
	for(const edit of [
		c=>{c[2].output=c[0].author;}
		, c=>{c[1].component=c[0].component;}
		, c=>{c[1].cache.policy="use";}
		, c=>{c[2].runtime=c[2].component;}
		, c=>{c.pop();}
	]){
		const v=structuredClone(calls);edit(v);assert.throws(()=>check(v));
	}
});
test("Tariff coverage requires both hosted passes and all sixteen genuine relocated stock installations",async()=>{
	const original=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-tariff.json",import.meta.url)));
	assert.equal(new Set(await repairedTariffPositions(original)).size,24);
	const id="ordinary/5.36.3-threaded/prebuilt-only",reviewed="reviewed/5.36.3-threaded/prebuilt-only";
	for(const edit of [
		r=>{delete r.independent[id];},r=>{r.independent[id]=r.independent[reviewed];}
		, r=>{r.independent[id].relocated=sha256("never moved");}
		, r=>{r.hosted.uploads.control.upload++;}
		, r=>{r.independent[id].traces.runtime.operation="generated-xs-only";}
		, r=>{r.independent[id].resolution.requested.push("LeanBridge::Runtime");}
		, r=>{r.independent[id].observed.application.pop();}
		, r=>{r.observations[0].observed.fields.recovered=0;}
		, r=>{r.captures[2].author=r.captures[0].author;}
		, r=>{r.comparison=sha256("different hosted build");}
	]){
		const r=structuredClone(original);edit(r);await assert.rejects(repairedTariffPositions(r));
	}
});
