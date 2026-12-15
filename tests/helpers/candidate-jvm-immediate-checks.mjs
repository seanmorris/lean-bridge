/** @file Distinguish a leased cursor from the basic managed iterator contracts. */
import assert from "node:assert/strict";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {dialsSites} from "../../scripts/lib/candidate-dials.mjs";
import {checkJvmDialsRuns,jvmDialsPackage} from "../../scripts/lib/candidate-jvm-immediate-install.mjs";
import {checkJvmDialsTicket} from "../../scripts/lib/candidate-jvm-dials-archive.mjs";

test("a managed cursor needs the extra leased ticket protocol; the basic three remain a different contract",()=>{
	const sites=[
		["Dials.sequence","Dials.next","Dials.finish","BaseIO"]
		, ["Dials.checked","Dials.checkedNext","Dials.finish","EIO"]

		, ["Dials.units","Dials.nextUnit","Dials.finish","IO"]
		, ["TicketPulls.tickets","TicketPulls.nextTicket","TicketPulls.closeTicket","EIO"]];
	const ticketType={kind: "named",id: "lean:TicketPulls.Ticket"};
	const declarations=sites.map(([open,next,close,effect],i)=>({
		id: "lean:"+open,resultMode: "iterator"
	, source: {producer: "lean",declaration: open
		, extensions: {"lean-bridge.dev/pull-protocol": {open,next,close},"lean-bridge.dev/pull-effect": effect,...i===3?{}:{"lean-bridge.dev/native-effects-v1": {close: ["capability:native.filesystem"]}}}}
		, effects: []
		, failure: {errors: ["error:Step."+open]}
		, result: i===3?{ownership: "lease",type: ticketType}:{}}));
	const ir={
		schemaVersion: 3
		, declarations: [...declarations,...["Dials.counts","TicketPulls.issue","TicketPulls.readTicket","TicketPulls.closedTickets"].map(declaration=>({source: {declaration}}))]
		, types: [{
			id: ticketType.id
			, kind: "resource"
			, representation: "identity"
			, source: {declaration: "TicketPulls.Ticket",extensions: {"lean-bridge.dev/resource-identity": sha256("ticket")}}
			, resource: {kindId: "resource:TicketPulls.Ticket/"+sha256("ticket")}}]
		, errors: [{id: "error:Step.Dials.checked"},{id: "error:Step.TicketPulls.tickets",payload: ticketType}]};
	checkJvmDialsTicket(ir);
	const swapped=structuredClone(ir);swapped.types[0].resource.kindId="resource:Other.Ticket/"+sha256("ticket");assert.throws(()=>checkJvmDialsTicket(swapped));
	assert.equal(dialsSites(ir,"maven").length,4);assert.throws(()=>dialsSites(ir));
	const smaller={...ir,declarations: ir.declarations.filter(d=>!d.source.declaration.startsWith("TicketPulls."))};
	assert.equal(dialsSites(smaller).length,3);assert.throws(()=>dialsSites(smaller,"maven"));
	for(const change of [
		m=>{m.declarations[3].result.ownership="value";}
		, m=>{m.errors[1].payload=null;}
		, m=>{m.declarations[3].effects=["async"];}
		, m=>{m.declarations[3].source.extensions["lean-bridge.dev/pull-protocol"].next="Dials.checkedNext";}]){
		const m=structuredClone(ir);change(m);assert.throws(()=>dialsSites(m,"maven"));
		}
});
test("one language, a swapped observation or an unclosed JVM cannot stand in for both clients",()=>{
	const inputs={clients: {}},obs={};
	for(const [lang,ext,counts] of [["Java","java","71307:2"],["Kotlin","kt","61206:1"]])
{
		const sources={};for(const n of ["InstalledCursor."+ext,lang+"CursorWitness."+ext])
{inputs.clients[n]=Buffer.from(n);sources[n]=sha256(n);}
		obs[lang]={
			sources
			, classSha256: sha256(lang)
			, iterate: {stdout: lang+":iterate:"+counts+"\nitem:0\nDials.checkedNext:step:exhausted=true",state: "closed"}
			, shutdown: {stdout: lang+":shutdown:10100:0",state: "closed"}};
}
	checkJvmDialsRuns(obs,inputs);
	for(const change of [v=>{delete v.Kotlin;},v=>{v.Kotlin.iterate=v.Java.iterate;},v=>{v.Java.shutdown.state="open";},v=>{v.Kotlin.classSha256=v.Java.classSha256;}])
{
		const m=structuredClone(obs);change(m);assert.throws(()=>checkJvmDialsRuns(m,inputs));
}
});
test("the Maven handoff requires both the exact JAR and its POM",()=>{
	const p={
		role: "component"
		, target: "maven"
		, ecosystem: "maven"
		, profile: "native-jvm-io-v1"
		, name: "org.example:dials"
		, version: "1.0.0"
		, runtimeDelivery: "embedded"
		, requires: []
		, artifacts: ["jar","pom"].map(ext=>({path: "archives/dials-1.0.0."+ext,bytes: 42,sha256: sha256(ext)}))};
	assert.equal(jvmDialsPackage([p]),p);assert.throws(()=>jvmDialsPackage([{...p,artifacts: [p.artifacts[0]]}]));
	assert.throws(()=>jvmDialsPackage([{...p,profile: "native-jvm-task-v1"}]));
});
