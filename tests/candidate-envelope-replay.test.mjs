/** @file Check library identity and trial logs when replaying recursive Envelope packages. */
import assert from "node:assert/strict";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkEnvelopeLibraries,compareEnvelopePasses} from "../scripts/lib/candidate-envelope-replay.mjs";

test("mapped PHP libraries must be exactly the shipped libraries, with the NuGet component and runtime",()=>{
	const ids=Object.fromEntries(["libcomponent_0123456789abcdef0123.so","libleanshared.so","liblean_bridge_native.so","librecursive.so"].map((k,i)=>[k,String(i).repeat(64)]));
	const pack={runtime: "a".repeat(64),libs: Object.fromEntries(Object.entries(ids).map(([k,sha256])=>["native/linux-x64/"+k,{sha256}]))};
	const nuget={runtime: pack.runtime,component: "0".repeat(64)},tools={php: {version: "8.3.6"}};
	const shown=(libs=ids,hostVersion="8.3.6")=>({outputs: [[JSON.stringify({nativeLibraries: libs,hostVersion})]]});
	checkEnvelopeLibraries(shown(),pack,nuget,tools);
	assert.throws(()=>checkEnvelopeLibraries(shown(),"",nuget,tools));
	for(const key of Object.keys(ids))
{
		const missing={...ids};delete missing[key];assert.throws(()=>checkEnvelopeLibraries(shown(missing),pack,nuget,tools));
		assert.throws(()=>checkEnvelopeLibraries(shown({...ids,[key]: "f".repeat(64)}),pack,nuget,tools));
}
	assert.throws(()=>checkEnvelopeLibraries(shown(),pack,{...nuget,component: ids["librecursive.so"]},tools));
	assert.throws(()=>checkEnvelopeLibraries(shown(),pack,{...nuget,runtime: "b".repeat(64)},tools));
	assert.throws(()=>checkEnvelopeLibraries(shown(ids,"8.3.7"),pack,nuget,tools));
});
test("each independent handoff needs its own trial and the matching terminal log event",()=>{
	const hash=v=>sha256(canonicalJson(v)),route="reviewed-ir",release={binding: "exact"},observations={dotnet: "recovered","php-native": "recovered"};
	const verified=["first","second"].map(pass=>({trial: {route,pass,release,clients: {execution: pass}},observations}));
	const trials=verified.map(({trial})=>({semantic: hash({release,observations}),original: hash(trial)}));
	const group={route,trials},logged=trials.map(v=>v.semantic);
	compareEnvelopePasses(group,logged,verified);
	assert.throws(()=>compareEnvelopePasses(group,logged,[verified[0],verified[0]]));
	assert.throws(()=>compareEnvelopePasses(group,logged.slice(1),verified));
	assert.throws(()=>compareEnvelopePasses(group,["a".repeat(64),logged[1]],verified));
	assert.throws(()=>compareEnvelopePasses({...group,route: "ordinary-source"},logged,verified));
	const mutated=structuredClone(verified);mutated[1].observations.dotnet="no recovery";
	const claim=structuredClone(group);claim.trials[1].semantic=hash({release,observations: mutated[1].observations});
	assert.throws(()=>compareEnvelopePasses(claim,claim.trials.map(v=>v.semantic),mutated));
});
