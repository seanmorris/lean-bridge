/** @file Tariff needs its own source, runtime, compiler calls and clean installations on every supported ABI. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkPerlTariffBuilds,perlTariffControl} from "../scripts/lib/repaired-perl-tariff.mjs";
test("the authenticated Tariff authors cannot share a build directory or substitute a sibling CPAN archive",async ()=>{
	const prior=await perlTariffControl(),facts={first:prior.facts,second:prior.facts};
	const calls=["first","second"].flatMap(pass=>["ordinary","reviewed"].map(route=>{
		const {identity,receipt,packages}=prior.facts[route];return {pass,route,identity,receipt,cache:{policy:"off",directory:null},targets:["cpan"],
			author:sha256(pass+route+"author"),output:sha256(pass+route+"output"),component:packages.component.archive,runtime:packages.runtime.archive};
	}));
	const check=xs=>checkPerlTariffBuilds(xs,facts);assert.equal(check(calls).length,8);
	for(const edit of [
		c=>{c[2].output=c[0].author;},c=>{c[1].component=c[0].component;},c=>{c[1].cache.policy="use";},c=>{c[2].runtime=c[2].component;},c=>{c.pop();}
	]){
		const v=structuredClone(calls);edit(v);assert.throws(()=>check(v));
	}
});
