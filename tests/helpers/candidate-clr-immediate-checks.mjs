import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {sha256} from "../../src/capsule/node.mjs";
import {clrDialsPackage,checkClrDialsObservations} from "../../scripts/lib/candidate-clr-immediate-install.mjs";
const clients=Object.fromEntries([["InstalledCursor.cs","native-immediate-cursor"],["Audit.cs","dotnet-sync-io"],["Boundary.cs","candidate-clr-immediate"]].map(([n,d])=>[n,readFileSync(new URL("../fixtures/"+d+"/"+n,import.meta.url))]));
test("the C# Dials consumer must install the exact NuGet component with its embedded runtime",()=>{
	const p={role:"component",target:"nuget",ecosystem:"nuget",profile:"native-dotnet-io-v1",name:"Acme.Dials",version:"1.0.0",runtimeDelivery:"embedded",requires:[],artifacts:[{path:"archives/Acme.Dials.1.0.0.nupkg",sha256:sha256("pkg"),bytes:20}]};
	assert.deepEqual(clrDialsPackage([p]),p);
	for(const bad of [[p,p],[{...p,requires:["runtime"]}],[{...p,profile:"native-dotnet-task-v1"}],[{...p,artifacts:[{...p.artifacts[0],path:"archives/other.nupkg"}]}]])assert.throws(()=>clrDialsPackage(bad));
});
test("C# distinguishes exhaustion, projected Unit values, a typed error, and cleanup on process exit",()=>{
	const h=n=>sha256(clients[n]),out=(stdout)=>({stdout,state:"closed"});
	const v={original:{client:sha256("original"),deps:sha256("deps"),sources:{"InstalledCursor.cs":h("InstalledCursor.cs"),"Audit.cs":h("Audit.cs")},runs:{ordinary:out("7 opens, 11 pulls, 7 closes"),shutdown:out("")}},
		boundary:{client:sha256("boundary"),deps:sha256("deps"),sources:{"Boundary.cs":h("Boundary.cs")},runs:{boundary:out("empty:False\nunits:True,True\nDials.checked:factory\nitem:0\nDials.checkedNext:step:exhausted=True\nrecovered:0,1\ncounts:40904")}}};
	checkClrDialsObservations(v,{clients});
	for(const mutate of [x=>{x.original.runs.shutdown.state="open";},x=>{x.boundary.runs.boundary.stdout=x.boundary.runs.boundary.stdout.replace("units:True,True","units:");},
		x=>{x.boundary.sources["Boundary.cs"]=h("InstalledCursor.cs");},x=>{x.boundary.client=x.original.client;},x=>{delete x.original.runs.ordinary;}]){
		const bad=structuredClone(v);mutate(bad);assert.throws(()=>checkClrDialsObservations(bad,{clients}));
	}
});
