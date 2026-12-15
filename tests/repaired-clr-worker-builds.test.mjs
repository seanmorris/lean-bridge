/** @file Verify the two independent CLR worker builds. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {sha256} from "../src/capsule/node.mjs";
import {checkRepairedClrWorkerBuilds} from "../scripts/lib/repaired-clr-worker-builds.mjs";
test("join all six observed publications to their own archive, cold roots, runtime and primary cursor",async()=>{
	const hist=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/clr-workers.json",import.meta.url))),passes={};
	for(const pass of ["first","second"])
{
		const packs=hist.passes[pass].packs,captures={},contracts={};
		for(const p of Object.values(packs))
{
			const {route,archive,receipt,publicIr,elaboration,runtime,tree,binding}=p;
			captures[route]={
				route
				, archive
				, receipt
				, publicIr
				, elaboration
				, runtime
				, tree
				, binding
				, cache: {policy: "off",directory: null}
				, targets: ["nuget"]
				, cli: sha256("cli")
				, entry: sha256("entry")
				, author: sha256(pass+route+"input")
				, output: sha256(pass+route+"output")};
			if(route!=="peer")contracts[route]={delivery: {publicIr},cursor: {assembly: p.dll,site: {protocol: {open: "Workers.series"},mode: "async-iterator"},facade: sha256("facade")}};
}passes[pass]={packs,captures,contracts};
}
	const check=v=>checkRepairedClrWorkerBuilds(hist,v);check(passes);
	for(const mutate of [
		v=>delete v.first.captures.peer
		, v=>v.second.captures.peer.author=v.first.captures.peer.author

		, v=>v.first.captures.ordinary.cli=sha256("another CLI")
		, v=>v.first.captures.peer.cache.policy="read"
		, v=>v.second.captures.reviewed.archive=v.first.packs.ordinary.archive
		, v=>v.second.captures.ordinary.elaboration=sha256("substitute")
		, v=>v.first.contracts.peer=v.first.contracts.ordinary
		, v=>v.first.contracts.ordinary.cursor.assembly=v.first.packs.peer.dll]){
		const bad=structuredClone(passes);mutate(bad);assert.throws(()=>check(bad));
		}
});
