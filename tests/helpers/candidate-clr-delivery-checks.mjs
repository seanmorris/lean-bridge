/** @file Check the NuGet cache and deployed C# delivery files. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {clrDonor,clrDeliveryOutput,deliveryMessage,deliverySourcePins,clrNugetCacheMembers} from "../../scripts/lib/candidate-clr-worker-delivery.mjs";
const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/clr-workers.json",import.meta.url));
test("NuGet cache uses the lowercase nuspec and keeps library hashes; neither OPC file is installed",()=>{
	const files={"Acme.Peer.nuspec": 1,"[Content_Types].xml": 2,"_rels/.rels": 3,"lib/net8.0/Peer.dll": 4};
	assert.deepEqual(clrNugetCacheMembers("Acme.Peer",files),{"acme.peer.nuspec": 1,"lib/net8.0/Peer.dll": 4});
	assert.throws(()=>clrNugetCacheMembers("Acme.Workshop",files));
	assert.throws(()=>clrNugetCacheMembers("Acme.Peer",{...files,"acme.peer.nuspec": 5}));
});
test("CLR delivery requires both load orders plus the cancellation, teardown and recovery applications",()=>{
	assert.equal(sha256(raw),clrDonor);const lines=JSON.parse(raw).passes.first.results[0].consumers;
	const good={ab: [lines[0].slice(4),lines[1]],ba: [lines[2].slice(4),lines[3]],shutdown: [lines[4]],delivery: [deliveryMessage]};
	clrDeliveryOutput(good);for(const change of [o=>{o.ab=o.ba;},o=>{o.delivery=o.shutdown;},o=>{o.ba[0]="retired native drain: 1 -> 1";},o=>{delete o.shutdown;}])
{
		const bad=structuredClone(good);change(bad);assert.throws(()=>clrDeliveryOutput(bad));
}
});
test("the downstream C# probe observes a late callback, exactly one cancellation, and release without closing its binding",()=>{
	const b=readFileSync(new URL("../fixtures/candidate-clr-worker-delivery/Delivery.cs",import.meta.url));assert.equal(sha256(b),deliverySourcePins["Delivery.cs"]);
	const s=b.toString();for(const snippet of ["stop.Cancel();","GC.KeepAlive(capture);","return late;","!weak.IsAlive && calls==1 && terminals==1 && pending.IsCanceled","await a.Echo(x)","ReferenceEquals(typed.Payload,x)","mapped.Declaration==\"Workshop.mapped\""])assert.ok(s.includes(snippet));
});
