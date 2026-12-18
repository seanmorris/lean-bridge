/** @file Require a true named pip install on both floors, not an archive argument or a single version. */
import assert from "node:assert/strict";
import {basename} from "node:path";
import {pythonFixtures} from "./candidate-python-corpus.mjs";
const versions=["3.11.18","3.12.16"];
/**
 * Authenticate both pip selections, public runtime observations, original static probes and relocation.
 * A locally built interpreter and its bundled pip can differ from the original runner.
 *
 * @param suite - Original corpus group.
 * @param row - Verified package, actual source and original caller facts.
 * @param hosted - Named installation recorded by the original job.
 * @param local - Freshly repeated installation of those exact wheel bytes.
 * @param tools - Interpreter binaries selected by the original hosted job.
 */
export function comparePythonInstalls(suite,row,hosted,local,tools)
{
	const [,name]=pythonFixtures[suite],structured=suite==="structured-callables",file=basename(row.archive.path),archive=row.archive.sha256;
	assert.equal(file,name.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
	assert.deepEqual(row.facts.floors.map(f=>f.version),versions);assert.deepEqual(tools.map(t=>t.version),versions);assert.deepEqual(hosted.floors.map(f=>f.interpreter),tools.map(t=>t.sha256));
	for(const trace of [hosted,local])
	{
		assert.equal(trace.archive,archive);assert.deepEqual(trace.floors.map(f=>f.version),versions);
		for(const [i,f] of trace.floors.entries())
		{
			const e=row.facts.floors[i],sources=structured?{...e.sources,"documentation.py": e.documentation.sourceSha256}:{"python.py": row.facts.caller};
			assert.deepEqual(trace.sources,sources);assert.match(f.interpreter,/^[a-f0-9]{64}$/u);assert.equal(f.inner,row.inner);
			assert.match(f.resolution.pip,/^\d+\.\d+(?:\.\d+)*$/u);assert.deepEqual(f.resolution,{pip: f.resolution.pip,requested: [name+"==1.0.0"],selected: [{name,version: "1.0.0",file,sha256: archive,requested: true}]});
			if(structured)
			{
				assert.deepEqual([f.checker,f.negatives],[row.facts.checker,e.negatives]);assert.equal(e.negatives.length,13);
				assert.deepEqual(f.observations,[false,true].map(relocated=>({relocated,public: e.public,faults: e.faults,typed: true,documented: true})));
			}
			else
			{
				assert.deepEqual(f.observations,e.runs.map(r=>({relocated: r.relocated,public: r.stdout})));
				assert.deepEqual(f.observations.map(o=>o.relocated),[false,true]);
			}
		}
	}
	const stable=t=>t.floors.map(({interpreter,resolution,...rest})=>{void interpreter;const {pip,...selection}=resolution;void pip;return {...rest,selection};});
	assert.deepEqual(stable(hosted),stable(local));
}
