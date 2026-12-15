/** @file The two Rack field positions are counted once, regardless of ABI, build, relocation, or number of Box members. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkPythonHostFieldTrial,pythonHostFieldOutput} from "./candidate-python-host-fields.mjs";
import {immediateWheelUploads,passes,pythonFloors,routes} from "./candidate-python-immediate-replay.mjs";
const hash=x=>sha256(canonicalJson(x)),hex=x=>assert.match(x,/^[a-f0-9]{64}$/u),keys=(x,ks)=>assert.deepEqual(Object.keys(x).sort(),[...ks].sort());
/**
 * Validate the installed evidence for Python Rack host-object fields.
 *
 * @param r - Recorded package and application evidence for Python Rack host-object fields.
 */
export function pythonHostFieldKeys(r)
{
	const {schemaVersion,candidate,verifier,inputs,tools,hosted: h}=r;
	assert.deepEqual([schemaVersion,r.scope,candidate,verifier,h.run,h.job,h.attempt],[1,"installed-python-host-fields",corpusCandidate,"7405154520987abac87a964714250cc0452f7785",48335329159,148414678503,1]);
	assert.equal(hash(inputs),"3831c310369536b560d9cf3c11c38a9d1f5bc29cee2b1c3641ba7eba6e783a53");hex(r.log);
	keys(h.uploads,immediateWheelUploads);assert.equal(new Set(Object.values(h.uploads).map(u=>u.upload)).size,5);
	for(const [k,u] of Object.entries(h.uploads))
	{
		assert.ok(Number.isSafeInteger(u.upload)&&u.upload>0&&Number.isSafeInteger(u.bytes)&&u.bytes>0&&u.bytes<=(k==="control"?16:210)*2**20);
		assert.match(u.digest,/^sha256:[a-f0-9]{64}$/u);
	}
	keys(tools,Object.keys(pythonFloors));keys(r.floors,Object.keys(pythonFloors));assert.notEqual(tools["311"].binary,tools["312"].binary);
	const floors={};
	for(const [floor,version] of Object.entries(pythonFloors))
	{
		const {builds,facts,installs}=r.floors[floor];keys(facts,routes);keys(installs,routes);
		assert.equal(tools[floor].version,version);hex(tools[floor].binary);assert.deepEqual(builds.map(b=>b.pass),passes);
		assert.notEqual(facts.ordinary.tree,facts.reviewed.tree);assert.notEqual(facts.ordinary.receipt,facts.reviewed.receipt);
		assert.deepEqual(facts.ordinary.packs.runtime,facts.reviewed.packs.runtime);
		const executions={};
		for(const route of routes)
		{
			const fact=facts[route];assert.deepEqual(fact.sites,{record: "lean:Workshop.Rack",fields: ["primary","backup"],type: "host:meter.Box",operation: "lean:Workshop.reorder"});
			const report={route,pythonVersion: version,consumerSha256: inputs.original.clients.python.sha256,observed: pythonHostFieldOutput,packageSetSha256: fact.receipt,reviewedSourceSha256: route==="reviewed"?inputs.original.reviewedInput:null};
			checkPythonHostFieldTrial({fact,installed: installs[route],report},inputs,route,floor,version);executions[route]=hash(report);
			keys(fact.packs,["component","runtime"]);const {component,runtime}=fact.packs;
			assert.deepEqual([component.name,component.version,runtime.name,component.runtime],["lean-meter","2.0.1","lean-bridge-host-runtime",runtime.runtime]);
			assert.equal(component.artifact.path,"archives/lean_meter-2.0.1-cp"+floor+"-cp"+floor+"-linux_x86_64.whl");
			assert.equal(runtime.artifact.path,"archives/lean_bridge_host_runtime-"+runtime.version+"-py3-none-linux_x86_64.whl");
			for(const p of [component,runtime])
			{assert.ok(p.artifact.bytes>0);[p.record,p.artifact.sha256,p.runtime,...Object.values(p.payload)].forEach(hex);}
			assert.deepEqual([component.payload["lean_meter/binding-ir.json"],component.payload["lean_meter/elaboration.json"]],[fact.review,fact.elaboration]);
			hex(component.payload["lean_meter/_native.cpython-"+floor+"-x86_64-linux-gnu.so"]);
		}
		floors[floor]=builds.map(b=>{
			hex(b.tap);assert.deepEqual(b.executions,executions);assert.deepEqual([b.facts,b.installs],[hash(facts),hash(installs)]);
			return {pass: b.pass,tap: b.tap,facts,installs};
		});
	}
	assert.equal(r.comparison,hash({schemaVersion,candidate,verifier,inputs,tools,floors}));
	return ["ordinary-source","reviewed-ir"].map(route=>"python/host-object/"+route+"/field");
}
/**
 * Register verified positions for Python Rack host-object fields.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addPythonHostFieldCells(exact,ledger,read)
{
	const pin=ledger.pythonHostFields;if(!pin)return 0;assert.equal(ledger.candidate,corpusCandidate);
	const name="python-host-fields",b=read(name),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));
	assert.equal(pin.sha256,"e531b18b975fe1f02c2cd66c765929cf28bd787e1d792c3bbd1673a2b1fd17f4");assert.equal(sha256(b),pin.sha256);
	assert.deepEqual([pin.hosted,pin.log,pin.comparison,pin.voComment],[r.hosted,r.log,r.comparison,6313]);
	const ks=pythonHostFieldKeys(r);for(const k of ks)assert.ok(!exact.has(k),k);
	for(const k of ks)exact.set(k,{evidence: name,voComment: pin.voComment});return ks.length;
}
