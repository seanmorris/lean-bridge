/** @file Accept only exact Python archive positions independently exercised on both CPython floors. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { joinCallableCorpus,mergeNativeCorpusPositions } from "./candidate-callable-join.mjs";
import { pythonFixtures } from "./candidate-python-corpus.mjs";

const versions=["3.11.18","3.12.16"], routes=["ordinary-source","reviewed-ir"], passes=["first","second"];
const digest=h=>assert.match(h,/^[0-9a-f]{64}$/u);

/**
 * Require both unchanged public callers, the observed 3.12-only diagnostic, or
 * the executed structured, typed, fault and documentation callers on both floors.
 *
 * @param row - One independently reproduced route.
 * @param fixture - Original Python wheel suite.
 * @param python - The logged producer interpreter hashes and exact versions.
 */
export function assertPythonCorpusRoute(row,fixture,python)
{
	const [,name]=pythonFixtures[fixture], facts=row.facts;
	assert.equal(row.archive.path,"archives/"+name.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl");
	for(const h of [row.archive.sha256,row.inner,facts.caller,...python.map(p=>p.sha256)]) digest(h);
	assert.deepEqual(python.map(p=>p.version),versions); assert.notEqual(python[0].sha256,python[1].sha256);
	assert.deepEqual(facts.floors.map(f=>f.version),versions); assert.ok(Number.isSafeInteger(facts.checks) && facts.checks>=100);
	for(const [i,f] of facts.floors.entries())
	{
		if(fixture==="structured-callables")
		{
			assert.match(facts.checker,/^mypy 2\.3\.1\b/u);
			assert.equal(f.public.checks,facts.checks); assert.ok(f.public.rejected>100 && f.public.calls>=1500 && f.faults.faults>0);
			assert.ok(f.documentation.executed && f.documentation.checked); digest(f.documentation.sourceSha256);
			assert.equal(f.sources["python.py"],facts.caller); assert.deepEqual(f.requires,[]); assert.equal(f.dependency,null);
			assert.equal(f.negatives.length,13); assert.equal(new Set(f.negatives.map(n=>n.name)).size,13);
			for(const n of f.negatives)
			{ digest(n.sourceSha256); assert.ok(n.errors>0); }
		}
		else
		{
			assert.equal(f.inner,row.inner); assert.equal(f.interpreter,python[i].sha256);
			const prefix=fixture==="callables" ? "callable" : "compound", checks=facts.checks+(fixture==="callables" ? 2*i : 0);
			assert.deepEqual(f.runs,[false,true].map(relocated=>({relocated,stdout: prefix+"-python-ok:"+checks+"\n"})));
		}
	}
}

/**
 * Read the accepted original upload pin; neither a successful producer job nor
 * an unpinned receipt can qualify a Python position.
 *
 * @param exact - Already qualified cells.
 * @param ledger - Exact immutable candidate and qualified artifact pins.
 * @param read - Compact receipt reader.
 */
export function addPythonCorpusCells(exact,ledger,read)
{
	const pin=ledger.pythonCorpus,bytes=read("pypi-corpus"); assert.equal(sha256(bytes),pin.sha256);
	const r=JSON.parse(bytes),h=r.hosted; assert.equal(r.candidate,ledger.candidate); assert.equal(r.scope,"direct-pypi-corpus");
	assert.deepEqual(r.failures,[]); assert.match(r.verifier,/^[0-9a-f]{40}$/u);
	assert.deepEqual([r.verifier,h.runId,h.job.id],[pin.verifier,pin.run,pin.job]);
	assert.equal(h.workflow,".github/workflows/candidate-native-delivery.yml"); assert.equal(h.event,"create");
	assert.equal(h.job.name,"Installed Python primitive callbacks, structured callbacks and compounds");
	assert.equal(h.artifact.name,"candidate-python-corpus-"+r.candidate+"-"+r.verifier);
	assert.deepEqual([h.artifact.id,h.artifact.apiDigest],[pin.upload,pin.digest]);
	assert.equal(h.artifact.apiDigest,"sha256:"+h.artifact.sha256);
	const keys=["callables","compounds"].flatMap(f=>passes.flatMap(p=>routes.map(route=>[f,p,route].join("/"))));
	assert.deepEqual(Object.keys(r.relocations).sort(),keys.sort()); for(const hash of Object.values(r.relocations)) digest(hash);
	const batch=new Map(); joinCallableCorpus(batch,r,{
		profile: "python",prefix: "pypi",voComment: pin.voComment,unitCompared: true
		, validate: (row,fixture)=>assertPythonCorpusRoute(row,fixture,r.python)
	});
	assert.equal(batch.size,220); return mergeNativeCorpusPositions(exact,batch,"python","pypi");
}
