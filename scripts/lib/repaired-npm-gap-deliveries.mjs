/** @file Bind the two independently named public applications and their transitively supplied runtime to the tested archives. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {gapProjects} from "./candidate-npm-gap-archives.mjs";
export const syncGapParents={Pulls: "543128345c0b0c0403c6807c317e57648d7577b4c6b792eeb25ac2b43ce3d854",Gauge: "f7a46558f18454901791212858dfc3564c35be4c6353a49d34cc6977aaefcc8c"};
/**
 * Compare both named installations, retaining differences in browser version as metadata only.
 *
 * @param hosted - Authenticated original Node and browser caller records.
 * @param fresh - Independently reinstalled public applications.
 */
export function compareGapExecutions(hosted,fresh)
{
	const normalize=input=>{
		const r=structuredClone(input);assert.deepEqual(Object.keys(r.groups).sort(),["browser","node"]);
		for(const g of Object.values(r.groups))assert.deepEqual(g.map(b=>b.route),["ordinary","reviewed"]);
		for(const b of r.groups.browser)
		{
			assert.deepEqual(Object.keys(b.engines).sort(),["chromium","firefox","webkit"]);
			for(const e of Object.values(b.engines))
			{assert.match(e.version,/^\d+(?:\.\d+)+$/u);delete e.version;}
		}
		return r;
	};
	assert.deepEqual(normalize(hosted),normalize(fresh));
}
/**
 * Check the resolver graph as well as the public calls. A successful explicit runtime install is not enough.
 *
 * @param module - Synchronous iterator or host-object field fixture.
 * @param r - Named install and exact source-free observations.
 * @param previous - Original earlier upload and consumer evidence.
 * @param historical - Compare byte-for-byte with the historical release.
 * @param browsers - Validate a real browser application, including its declared React dependency.
 */
export function compareNamedGap(module,r,previous,historical,browsers=false)
{
	assert.equal(sha256(previous),syncGapParents[module]);const old=JSON.parse(previous);
	if(historical)assert.deepEqual(r.original,old.local.original);
	const builds=r.original.builds;
	assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);
	for(const [i,row] of r.rows.entries())
	{
		const {resolved,engines,wasm,...calls}=row,earlier=old.local.rows[i];
		if(browsers)
		{
			const ref=old.report.rows[i];assert.deepEqual(Object.keys(engines).sort(),["chromium","firefox","webkit"]);
			for(const [k,b] of Object.entries(engines))assert.deepEqual(b.observations,ref.engines[k].observations);
			if(historical)assert.deepEqual(wasm,ref.wasm);
		}
		else assert.deepEqual([engines,wasm],[undefined,undefined]);
		if(historical)assert.deepEqual(calls,earlier);
		else for(const k of ["route","before","after","sources","compiler","driver","emitted","tsc"])assert.deepEqual(calls[k],earlier[k]);
		const want=builds.filter(b=>(b.module===module&&b.route===calls.route)||b.module==="Inspector"),rt="@lean-bridge/runtime";
		assert.deepEqual(want.map(x=>x.module),module==="Gauge"?["Inspector","Gauge"]:["Pulls"]);
		const direct=Object.fromEntries(want.map(b=>[gapProjects[b.module].name,"1.0.0"]));
		if(browsers)for(const k of ["react","react-dom"])direct[k]=resolved.packages[k].version;
		assert.deepEqual(resolved.direct,direct);assert.deepEqual(Object.keys(resolved.packages).sort(),[rt,...Object.keys(direct),...browsers?["scheduler"]:[]].sort());
		const runtime=resolved.packages[rt];assert.deepEqual(runtime.dependencies,{});
		for(const b of want)
		{
			const p=resolved.packages[gapProjects[b.module].name];assert.equal(runtime.archive,b.runtime.sha256);
			assert.deepEqual([p.archive,p.version,p.dependencies],[b.component.sha256,"1.0.0",{[rt]: runtime.version}]);
		}
		for(const p of Object.values(resolved.packages))
		{assert.match(p.files,/^[a-f0-9]{64}$/u);assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/u);}
	}
}
