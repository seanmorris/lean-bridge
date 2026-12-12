/** @file Control evidence proves caller accounting, never qualification of a different revision. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {scriptedCorpusClaims,scriptedCorpusLane,scriptedCorpusPositions,scriptedCorpusTools} from "../scripts/lib/successor-scripted-corpus.mjs";

for(const [profile,name] of [["python","pypi"],["ruby","rubygems"]])
	test(profile+" requires the original sources and every interpreter and relocated execution",async()=>{
		const r=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+name+"-corpus.json",import.meta.url)));
		const py=profile==="python",tools=r[profile],events=py?tools.flatMap(t=>["Python "+t.version,t.sha256+"  "+t.path]):[tools.version,...[tools.interpreter,tools.gems].map(t=>t.sha256+"  "+t.path)];
		r.tools=scriptedCorpusTools(profile,events);assert.deepEqual(r.tools,tools);
		assert.throws(()=>scriptedCorpusTools(profile,events.slice(0,-1)));
		r.inputs={};r.relocations??={};
		for(const [f,rows] of Object.entries(r.results))
		{
			const v=rows[0].facts,i=r.inputs[f]={test: r.originals[f].first.test,callers: {[py?"python.py":"ruby.rb"]: v.caller}};
			if(f==="structured-callables")
			{
				const s=py?v.floors[0]:v;i.callers=s.sources??s.sourceHashes;i.example=s.documentation.sourceSha256;
			}
			else if(!py&&f==="compounds")i.callers["ruby-faults.rb"]=v.probe;
		}
		assert.equal(scriptedCorpusPositions(profile,r).length,220);assert.throws(()=>scriptedCorpusClaims(profile,scriptedCorpusLane(profile,1,2),r));
		const invalid=mutate=>{const c=structuredClone(r);mutate(c);assert.throws(()=>scriptedCorpusPositions(profile,c));};
		invalid(c=>{c.inputs.compounds.test=c.inputs.callables.test;});
		invalid(c=>{c.inputs["structured-callables"].example=c.inputs.compounds.test;});
		invalid(c=>{c.results.callables.pop();});
		if(py)
		{
			invalid(c=>{c.results.compounds[1].facts.floors.pop();});
			invalid(c=>{c.results.compounds[0].facts.floors[0].runs.pop();});
			invalid(c=>{delete c.relocations["callables/second/ordinary-source"];});
		}
		else invalid(c=>{c.results.callables[0].facts.relocation.runs.pop();});
	});
