/** @file Exercise the admission checker with a test-only install graph; these records are not release evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
import {workshopFiles} from "../scripts/lib/candidate-workshop-objects.mjs";
import {workshopInstalledPositions} from "../scripts/lib/successor-workshop-object-positions.mjs";
import {workshopNamedVerifier} from "../scripts/lib/successor-workshop-origin.mjs";
import {partitionRepairProgress,repairedWorkshopCases} from "../scripts/lib/workshop-package-repair-observations.mjs";

test("the repaired Workshop receipt adds forty installed calls, without inheriting a predecessor's coverage",()=>{
	const path="docs/evidence/package-repair-f3376a0/npm-workshop-objects-hosted.json";let bytes;
	try
	{bytes=readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
	{if(error.code!=="ENOENT")throw error;bytes=execFileSync("git",["show","HEAD:"+path]);}
	const ids=repairedWorkshopCases(bytes);assert.equal(ids.length,40);
	assert.throws(()=>repairedWorkshopCases(Buffer.concat([bytes,Buffer.from(" ")])));
	assert.deepEqual(partitionRepairProgress(["old","shared"],["new","missing"],["shared","new"]),{installable: 4,verifiedOnRepair: 2,verifiedOnBoth: 1,earlierOnly: 1,repairOnly: 1,unverifiedOnBoth: 1,needsRepairedEvidence: 2});
	assert.throws(()=>partitionRepairProgress(["old"],["new"],["unknown"]));assert.throws(()=>partitionRepairProgress(["old"],["new"],["new","new"]));
});

test("Workshop host objects need both named installs, real worker and mounted React results on each route",()=>{
	const path="docs/evidence/candidate-226b7fe8/npm-workshop-objects.json";let bytes;
	try
{bytes=readFileSync(new URL("../"+path,import.meta.url));}
	catch(error)
{if(error.code!=="ENOENT")throw error;bytes=execFileSync("git",["show","HEAD:"+path]);}
	assert.equal(sha256(bytes),"53931fff5a67aa4f3ed64e259a2fdf96add833e14976444fa05bc03bc6da8fe8");
	const r=JSON.parse(bytes),pkg="@lean-bridge/workshop-host-example",rt="@lean-bridge/runtime";
	assert.throws(()=>workshopInstalledPositions(r));
	r.scope="successor-installed-by-name-npm-workshop-objects";r.candidate=workshopPackageProduct;r.verifier=workshopNamedVerifier;
	r.packedAuthorCli="42bf3acc08ad45ffbff5ff47d86b23fc64fe5f09911354d8d9d2a844ae2e28a4";
	const sourceHashes=Object.fromEntries(Object.entries(workshopFiles).map(([name,source])=>[name,r.sources[source]]));
	const plainEntry=sha256(readFileSync(new URL("../scripts/fixtures/npm-workshop-plain.mjs",import.meta.url)));
	r.named={schemaVersion: 1,product: r.candidate,verifier: r.verifier,comparison: r.comparison,plainEntry,sourceHashes,rows: []};
	for(const row of r.rows)
	{
		const {route,replay,sdk,observations,engines,...facts}=row;assert.ok(sdk);
		const version="0.0.0-task1.r"+facts.runtimeIdentity;
		const packages={[pkg]: {archive: facts.component,dependencies: {[rt]: version}},[rt]: {archive: facts.runtime,version}};
		const graph={direct: {[pkg]: "1.0.0"},packages};replay.resolved=graph;
		const react={direct: {...graph.direct,react: "19.2.8","react-dom": "19.2.8"},packages: {...packages,react: {},"react-dom": {dependencies: {scheduler: "0.27.0"}},scheduler: {}}};
		const framework=[{name: "react"},{name: "react-dom"},{name: "scheduler"}];row.react={framework,resolved: react};
		const browsers={},assets=[facts.core,facts.main].sort();
		for(const kind of ["plain","react"])
		{
			const ui=kind==="react",first=Object.fromEntries(Object.entries(engines).map(([name,v])=>[name,ui?v:{version: v.version,observations: {page: v.observations.page,worker: v.observations.worker}}]));
			browsers[kind]={assets,first,relocated: structuredClone(first),resolved: ui?react:graph,framework: ui?framework:[],entrySha256: ui?sourceHashes["object-react.mjs"]:plainEntry};
		}
		for(const pass of ["first","second"])r.named.rows.push(structuredClone({route,pass,observed: observations,facts,named: {node: replay,receipt: facts.receipt,browsers}}));
	}
	const positions=workshopInstalledPositions(r);assert.equal(positions.length,40);assert.ok(!positions.some(k=>k.endsWith("/field")));
	for(const change of [
		v=>{delete v.browsers.plain.relocated.webkit.observations.worker;}
		, v=>{v.node.resolved.direct[rt]="*";}
		, v=>{v.browsers.react.first.firefox.observations.text="running";}
		, v=>{v.browsers.plain.assets.pop();}
		, v=>{v.node.typed.drained=false;}
	]){
		const bad=structuredClone(r);for(const b of bad.named.rows.slice(2))change(b.named);assert.throws(()=>workshopInstalledPositions(bad));
	}
	for(const bad of [{...r,packedAuthorCli: r.comparison},{...r,candidate: "c601940973e36c37c08b118f29538180f435b2ae"},{...r,verifier: "af1610bc1d416788bf0617d0f2d91ef4f1d3ed11"}])
		assert.throws(()=>workshopInstalledPositions(bad));
});
