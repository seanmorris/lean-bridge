/** @file Keep Counting and its shutdown and fork probes tied to the Python producer. */
import assert from "node:assert/strict";
import "./candidate-dials-checks.mjs";
import {execFileSync} from "node:child_process";
import test from "node:test";
import {checkImmediatePipReport,checkImmediatePythonSites,immediatePythonInputs} from "../../scripts/lib/candidate-python-immediate.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {checkImmediateObservation} from "../../scripts/lib/candidate-python-immediate-replay.mjs";
import {immediatePythonAuthor} from "../../scripts/lib/candidate-python-immediate-author.mjs";
import {inspectLeanProject} from "../../src/analyze/lean-project.mjs";
test("Counting, its shutdown and fork clients, the publisher, and the original test are frozen inputs",()=>{
	assert.equal(Object.keys(immediatePythonInputs(f=>execFileSync("git",["show",corpusCandidate+":"+f]))).length,8);
});
test("require immediate pulls, their real error declaration and the configured finalizer",()=>{
	const cursors=[["numbers","next","finish","BaseIO"],["checked","checkedNext","finish","EIO"],["units","nextUnit","writes","IO"]].map(([o,n,c,effect])=>{
		const p={open: "Counting."+o,next: "Counting."+n,close: "Counting."+c};return {id: "lean:"+p.open,resultMode: "iterator",effects: [],source: {producer: "lean",declaration: p.open,extensions: {"lean-bridge.dev/pull-effect": effect,"lean-bridge.dev/pull-protocol": p}},failure: {errors: o==="checked"?["error:Step.Counting.checked"]:[]}};
	});
	const e={selection: {synchronousIO: true,taskExports: [],asyncIterators: [],iterators: cursors.map(d=>d.source.extensions["lean-bridge.dev/pull-protocol"])}};
	const ir={schemaVersion: 3,errors: [{id: "error:Step.Counting.checked"}],declarations: cursors};assert.equal(Object.keys(checkImmediatePythonSites(ir,e)).length,3);
	for(const change of [x=>{x.errors=[];},x=>{x.declarations[0].resultMode="async-iterator";},x=>{x.declarations[1].effects=["async"];},x=>{x.declarations[2].source.extensions["lean-bridge.dev/pull-protocol"].close="Counting.finish";}])
{
		const x=structuredClone(ir);change(x);assert.throws(()=>checkImmediatePythonSites(x,e));
}
});
test("pip must select both exact local wheels when only the public component is requested",()=>{
	const ps=["runtime","component"].map((role,i)=>({role,name: i?"lean-counting":"lean-bridge-host-runtime",version: i?"1.0.0":"1+test",artifacts: [{path: "archives/"+role+".whl",sha256: String(i).repeat(64)}]}));
	const report={version: "1",install: ps.map(p=>({metadata: {name: p.name,version: p.version},is_direct: false,requested: p.role==="component",download_info: {url: "file:///feed/"+p.artifacts[0].path,archive_info: {hashes: {sha256: p.artifacts[0].sha256}}}}))};
	assert.deepEqual(Object.keys(checkImmediatePipReport(report,ps,"/feed")),["runtime","component"]);
	for(const mutate of [a=>{a.pop();},a=>{a[0].requested=true;},a=>{a[0].download_info.url="https://example.invalid/runtime.whl";},a=>{a[1].download_info.archive_info.hashes.sha256="1";},a=>{a[1].is_direct=true;}])
{
		const c=structuredClone(report);mutate(c.install);assert.throws(()=>checkImmediatePipReport(c,ps,"/feed"));
}
});
test("the standalone Counting source tree matches its frozen source, license and ordinary configuration",async()=>{
	const get=f=>execFileSync("git",["show",corpusCandidate+":"+f]);
	const original=await immediatePythonAuthor("ordinary",null,get,inspectLeanProject);
	assert.deepEqual(original,{tree: "efc6137afd783f187887f4654984999966f9086634aa4e1d26fe617fa38d28ab",configuration: "c4784e94c05e056ff68dcbd113732324a8d7738f42aceda6dc67a69e469f6a04",review: null});
	const changed=await immediatePythonAuthor("ordinary",null,f=>f.endsWith("Counting.lean")?Buffer.concat([get(f),Buffer.from("\n")]):get(f),inspectLeanProject);
	assert.notEqual(changed.tree,original.tree);assert.equal(changed.configuration,original.configuration);
});
test("a normal iteration result alone cannot cover failed pulls, shutdown, fork and relocation",()=>{
	const p={packs: Object.fromEntries(["runtime","component"].map(k=>[k,{name: k,version: "1",artifact: {sha256: k}}]))};
	const result={"client.py": "immediate native pulls, both failure phases, affinity and seven finalizers passed\nshutdown closed the final live cursor exactly once\n","fork.py": "child exit left the owner cursor usable\n"};
	const x={version: "3.11.18",cold: result,relocated: {...result},resolved: Object.fromEntries(Object.entries(p.packs).map(([k,v])=>[k,{name: k,version: "1",requested: k==="component",wheel: v.artifact.sha256}]))};
	checkImmediateObservation(x,p,"3.11.18");
	for(const change of [r=>{r.resolved.runtime.requested=true;},r=>{r.cold["client.py"]=r.cold["client.py"].split("\n")[0];},r=>{delete r.relocated["fork.py"];},r=>{r.resolved.component.wheel="peer";}])
{const c=structuredClone(x);change(c);assert.throws(()=>checkImmediateObservation(c,p,"3.11.18"));}
});
