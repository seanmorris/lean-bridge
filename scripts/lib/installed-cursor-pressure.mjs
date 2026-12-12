/** @file Verify that the two independent builds per route exercised a real in-flight pull in every host. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {cursorPressureResult} from "./candidate-npm-gap-clients.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const pressureSources={"calls.mjs": "208791141caa6ec466bcc75f2d873237c2da61b5118ce7bef6a08dd7450641e6","calls.d.mts": "7146178bb5cd1757926cd62abcd92528428f12520604fa560063a22e09bd449c","typed.mts": "1fe231816e66e63db56cb4fbb8c4b23094bad60dbec99d7f2649efa1d52457e9","page.mjs": "a5714a546659111ca5192cb5e047340a1dcc07f6ab09815da3889636b567cc65","worker.mjs": "560190b27b1bc101dc4c033352aad64e35764138af5576b48c5616521dd0e650"};
const hash=s=>assert.match(s,/^[a-f0-9]{64}$/u);
/**
 * Browser version strings can change between CI and the reinstall. Every release byte, installed package and caller outcome must agree.
 *
 * @param hosted - Validated original observations.
 * @param fresh - Independent installations of the same original upload.
 */
export function compareCursorPressure(hosted,fresh)
{
	const normalized=r=>{
		const value=structuredClone(r);
		for(const row of value.rows)for(const k of ["engines","relocated"])for(const e of Object.values(row.browser[k]))delete e.version;
		return value;
	};
	assert.deepEqual(normalized(fresh),normalized(hosted));
}
/**
 * Validate the build and caller facts, not just matching hashes between repeated executions.
 *
 * @param previous - Authenticated original Workshop cursor receipt (not the same-named callback project).
 * @param r - Hosted observation or independent reinstall.
 * @param historical - A historical control cannot stand in for the repaired release.
 */
export function checkInstalledCursorPressure(previous,r,historical)
{
	assert.equal(sha256(previous),"bfe80d99083d0d29d4a199dc78004e5b477dfc1a95fadb71c60d4271248525de");
	const {original,rows: earlier}=JSON.parse(previous).local,product=historical?corpusCandidate:workshopPackageProduct;
	const names=["ordinary","reviewed"],{builds}=r;assert.match(r.verifier,/^[a-f0-9]{40}$/u);
	assert.deepEqual([r.scope,r.product,builds.scope,builds.candidate,builds.verifier,builds.schemaVersion],[historical?"historical-installed-cursor-pressure":"repaired-installed-cursor-pressure",product,"twice-built-npm-Workshop",product,r.verifier,1]);
	if(historical)
	{
		const {run,job,upload,digest,log}=original;
		assert.deepEqual([r.verifier,builds.rows,r.original],[original.verifier,original.builds,{run,job,upload,digest,log}]);
	}
	else assert.ok(!Object.hasOwn(r,"original"));
	assert.deepEqual(builds.rows.map(f=>[f.module,f.route]),names.map(k=>["Workshop",k]));
	assert.deepEqual(r.rows.map(row=>[row.route,row.pass]),names.flatMap(k=>["first","second"].map(b=>[k,b])));
	const [a,b]=builds.rows;assert.notEqual(a.receipt,b.receipt);assert.notEqual(a.component.sha256,b.component.sha256);
	for(const [i,row] of r.rows.entries())
	{
		const j=Math.floor(i/2),f=builds.rows[j],old=original.builds[j];
		for(const k of ["tree","review","ir","binding"])assert.deepEqual(f[k],old[k]);
		for(const h of [f.receipt,f.compiler,f.extractor,f.declarations,f.main,f.side,f.runtimeIdentity,f.runtime.sha256,f.component.sha256])hash(h);
		assert.deepEqual([row.receipt,f.main,f.runtimeIdentity,f.runtime],[f.receipt,a.main,a.runtimeIdentity,a.runtime]);
		const expected=cursorPressureResult(false),expectedCalls={js: expected,typed: expected},pkg="@lean-bridge/workshop-host-example",rt="@lean-bridge/runtime";
		for(const [key,c] of [["node",row.node],["browser",row.browser]])
		{
			const browser=key==="browser",graph=c.resolved,fw=browser?{react: "19.2.8","react-dom": "19.2.8"}:{};
			assert.deepEqual([c.before,c.after,c.sources,c.tsc,c.compiler,c.driver,c.emitted],[expectedCalls,expectedCalls,pressureSources,earlier[j].tsc,earlier[j].compiler,earlier[j].driver,"2efa83dd56957453dc58bec78b3c407c1159265d51968d76d55d4e351d27086a"]);
			assert.deepEqual(graph.direct,{[pkg]: "1.0.0",...fw});assert.deepEqual(Object.keys(graph.packages).sort(),[pkg,rt,...Object.keys(fw),...browser?["scheduler"]:[]].sort());
			const runtime=graph.packages[rt],component=graph.packages[pkg];assert.deepEqual([runtime.archive,runtime.dependencies,component.archive,component.version,component.dependencies],[f.runtime.sha256,{},f.component.sha256,"1.0.0",{[rt]: runtime.version}]);
			for(const p of Object.values(graph.packages))
			{hash(p.files);hash(p.archive);assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);}
			if(!browser)
			{assert.deepEqual([c.engines,c.relocated,c.wasm],[undefined,undefined,undefined]);continue;}
			assert.deepEqual(c.wasm,[f.side,f.main].sort());assert.deepEqual(Object.keys(c.engines).sort(),["chromium","firefox","webkit"]);assert.deepEqual(c.engines,c.relocated);
			for(const e of Object.values(c.engines))
			{
				assert.match(e.version,/^\d+(?:\.\d+)+$/u);
				assert.deepEqual(e.observations,{page: expected,react: cursorPressureResult(true),worker: cursorPressureResult(true)});
			}
			for(const name of [rt,pkg])assert.deepEqual(graph.packages[name],row.node.resolved.packages[name]);
		}
		if(row.pass==="second")assert.deepEqual({...row,pass: "first"},r.rows[i-1]);
	}
}
