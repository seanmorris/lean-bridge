import assert from "node:assert/strict";
import test from "node:test";
import {dialsSites} from "../../scripts/lib/candidate-dials.mjs";

test("Dials requires three distinct immediate protocols, a typed pull failure and filesystem close",()=>{
	const protocols=[["checked","checkedNext","EIO"],["sequence","next","BaseIO"],["units","nextUnit","IO"]];
	const ir={schemaVersion:3,errors:[{id:"error:Step.Dials.checked"}],declarations:protocols.map(([open,next,effect])=>({
		id:"lean:Dials."+open,resultMode:"iterator",effects:[],failure:{errors:open==="checked"?["error:Step.Dials.checked"]:[]},
		source:{producer:"lean",declaration:"Dials."+open,extensions:{"lean-bridge.dev/pull-protocol":{open:"Dials."+open,next:"Dials."+next,close:"Dials.finish"},
			"lean-bridge.dev/pull-effect":effect,"lean-bridge.dev/native-effects-v1":{close:["capability:native.filesystem"]}}}
	}))};ir.declarations.push({source:{declaration:"Dials.counts"},resultMode:"sync"});
	assert.equal(dialsSites(ir).length,3);
	for(const mutate of [v=>{v.errors=[];},v=>{v.declarations[0].failure.errors=[];},v=>{v.declarations[0].effects.push("async");},
		v=>{v.declarations[1].source.extensions["lean-bridge.dev/pull-protocol"].next="Dials.checkedNext";},
		v=>{v.declarations[2].source.extensions["lean-bridge.dev/pull-effect"]="BaseIO";},
		v=>{delete v.declarations[2].source.extensions["lean-bridge.dev/native-effects-v1"];},v=>{v.declarations.pop();}]){
		const bad=structuredClone(ir);mutate(bad);assert.throws(()=>dialsSites(bad));
	}
});
