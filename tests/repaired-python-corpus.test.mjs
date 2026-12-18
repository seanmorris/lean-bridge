/** @file Declaring a Python wheel, selecting it with pip, and using it on both floors are distinct requirements. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {readFileSync} from "node:fs";
import test from "node:test";
import {comparePythonInstalls} from "../scripts/lib/repaired-python-observations.mjs";
import {compareScriptedDeliveries,repairedScriptedLane,scriptedCorpusClaims,scriptedCorpusLane} from "../scripts/lib/successor-scripted-corpus.mjs";
const p=JSON.parse(readFileSync(new URL("../docs/evidence/successor-c601940/pypi-corpus-hosted.json",import.meta.url)));
test("an earlier Python receipt or another run cannot stand in for a repaired Python install",()=>{
	const old=scriptedCorpusLane("python",p.hosted.run,p.hosted.job),lane=repairedScriptedLane("python",48971693713,150623752374);
	assert.deepEqual(scriptedCorpusClaims("python",old,p),p.positions);
	assert.throws(()=>repairedScriptedLane("python",old.run,old.job));
	assert.throws(()=>repairedScriptedLane("python",lane.run,lane.job+1));
	assert.throws(()=>scriptedCorpusClaims("python",lane,p));
	const raw=readFileSync(new URL("../docs/evidence/successor-c601940/pypi-corpus-hosted.json",import.meta.url));
	assert.throws(()=>compareScriptedDeliveries("ruby",raw,p));assert.throws(()=>compareScriptedDeliveries("python",raw,p));
});
for(const [suite,rows] of Object.entries(p.results))test(suite+" requires both named installs and their exact observations",()=>{
	const row=rows[0],structured=suite==="structured-callables",name=basename(row.archive.path).split("-")[0].replaceAll("_","-"),e=row.facts.floors[0];
	const sources=structured?{...e.sources,"documentation.py": e.documentation.sourceSha256}:{"python.py": row.facts.caller};
	const floors=row.facts.floors.map((f,i)=>({
		version: f.version,interpreter: p.tools[i].sha256,inner: row.inner
		, resolution: {pip: "25.0",requested: [name+"==1.0.0"],selected: [{name,version: "1.0.0",file: basename(row.archive.path),sha256: row.archive.sha256,requested: true}]}
		, observations: structured?[false,true].map(relocated=>({relocated,public: f.public,faults: f.faults,typed: true,documented: true})):f.runs.map(r=>({relocated: r.relocated,public: r.stdout}))
		, ...structured?{checker: row.facts.checker,negatives: f.negatives}:{}
	}));
	const trace={archive: row.archive.sha256,sources,floors},local=structuredClone(trace);local.floors[1].interpreter="e".repeat(64);local.floors[1].resolution.pip="26.2";
	const check=(a,b)=>comparePythonInstalls(suite,row,a,b,p.tools);check(trace,local);
	if(suite==="callables")
	{const bad=structuredClone(trace);bad.floors[1].observations=bad.floors[0].observations;assert.throws(()=>check(bad,bad));}
	for(const change of [x=>{x.floors.pop();},x=>{x.sources["python.py"]=row.inner;},x=>{x.floors[0].resolution.requested=[];},x=>{x.floors[0].resolution.selected[0].sha256=row.inner;},x=>{x.floors[1].observations.pop();},...structured?[x=>{x.floors[1].negatives.pop();},x=>{x.floors[0].observations[0].documented=false;}]:[]])
	{const bad=structuredClone(trace);change(bad);assert.throws(()=>check(bad,bad));}
});
