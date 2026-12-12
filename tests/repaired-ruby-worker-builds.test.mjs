/** @file Distinguish two actual Ruby worker builds from a warm cache, sibling gem or historical installation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {checkRubyWorkerBuilds} from "../scripts/lib/repaired-ruby-worker-builds.mjs";
import {rubyWorkerRoutes} from "../scripts/lib/candidate-ruby-worker-evidence.mjs";
const old=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/ruby-workers.json",import.meta.url)));
test("two uncached Ruby primary, reviewed and peer build invocations require disjoint pass directories",()=>{
	const events=["first","second"].map(pass=>({pass,builds:rubyWorkerRoutes.map(route=>{
		const r=old.releases[route];return {route,cache:{policy:"off",directory:null},targets:["rubygems"],tree:r.source,receipt:r.receiptSha256,binding:r.bindingIr,runtime:r.runtime,
			gem:r.archive.sha256,author:sha256(pass+(route==="peer"?"peer":"primary")),output:sha256(pass+route+"output")};
	})}));
	checkRubyWorkerBuilds(events,old.releases);
	for(const change of [p=>{p.pop();},p=>{p[0].builds[1].receipt=old.releases.ordinary.receiptSha256;},p=>{p[0].builds[2].gem=old.releases.ordinary.archive.sha256;},
		p=>{p[1].builds[2].author=p[0].builds[1].output;},p=>{p[0].builds[1].targets=["npm"];},p=>{p[1].builds[0].cache.policy="use";}])
	{const copy=structuredClone(events);change(copy);assert.throws(()=>checkRubyWorkerBuilds(copy,old.releases));}
});
