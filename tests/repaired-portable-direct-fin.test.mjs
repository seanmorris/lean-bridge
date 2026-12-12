/** @file Check independent stock installations against their original release; no control earns repaired coverage. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sha256} from "../src/capsule/node.mjs";
import {directPortable} from "../scripts/lib/candidate-direct-fin-portable.mjs";
import {checkDirectFinInstalls,directFinParent} from "../scripts/lib/repaired-portable-direct-fin.mjs";
import {repairedPortableFinPositions} from "../scripts/lib/repaired-portable-direct-fin-inventory.mjs";
const read=p=>readFileSync(new URL("../docs/evidence/"+p,import.meta.url));
test("six rebuilt packages and their eight named installations prove twelve distinct Fin positions",()=>{
	const old=read("candidate-226b7fe8/portable-direct-fin.json"),control=read("package-repair-f3376a0/portable-direct-fin-install-controls.json");
	const repair=JSON.parse(read("package-repair-f3376a0/portable-direct-fin.json"));
	const check=(r,set=new Set())=>repairedPortableFinPositions(old,control,r,set);
	const verified=check(repair);assert.equal(verified.length,12);assert.throws(()=>check(repair,new Set(verified)));
	for(const mutate of [
		r=>{r.hosted.uploads["ordinary-source"]=r.hosted.uploads["reviewed-ir"];}
		, r=>{r.routes["reviewed-ir"].reinstalled.python.pop();}
		, r=>{r.routes["ordinary-source"].reinstalled.rust[0].resolution.source="path";}
		, r=>{r.routes["reviewed-ir"].reinstalled.ruby[0].observations[1].outputs=[];}
	]){
		const bad=structuredClone(repair);mutate(bad);assert.throws(()=>check(bad));
	}
});
test("pip, RubyGems and Cargo select the right Fin release and preserve all staged edge cases",()=>{
	const previous=read("candidate-226b7fe8/portable-direct-fin.json"),control=read("package-repair-f3376a0/portable-direct-fin-install-controls.json");
	assert.equal(sha256(previous),directFinParent);assert.equal(sha256(control),"3a3ebe840626b78a08e7af4f0c028eed0471c4264e550084f26834ad5adfdca0");
	const old=JSON.parse(previous),{controls,scope}=JSON.parse(control);assert.equal(scope,"historical-named-direct-fin-controls");
	assert.deepEqual(Object.keys(controls),["ordinary-source","reviewed-ir"]);
	for(const [route,r] of Object.entries(controls))
	{
		const facts=old.routes[route];assert.deepEqual([r.route,r.parent,r.upload],[route,directFinParent,old.hosted.uploads[route].id]);
		for(const [profile,{target}] of Object.entries(directPortable))
		{
			const pkg={name: "native-fin",version: "1.0.0",artifacts: [facts.release.archives[target]]};
			const check=traces=>checkDirectFinInstalls(profile,traces,facts,pkg,false),ts=r.runs[profile];check(ts);
			// A by-name reinstall alone does not turn a historical path-based build into a repaired named producer run.
			assert.throws(()=>checkDirectFinInstalls(profile,ts,facts,pkg,true));
			assert.throws(()=>check(controls[route==="ordinary-source"?"reviewed-ir":"ordinary-source"].runs[profile]));
			for(const change of [
				t=>{t[0].resolution.requested=[];},t=>{t[0].observations.pop();}
				, t=>{t[0].observations[1].outputs[1]="wrap returned an out-of-range value";}
				, t=>{t[0].bounds=t[0].source;}
			]){
				const bad=structuredClone(ts);change(bad);assert.throws(()=>check(bad));
			}
			if(profile==="python")assert.throws(()=>check(ts.slice(1)));
		}
	}
});
