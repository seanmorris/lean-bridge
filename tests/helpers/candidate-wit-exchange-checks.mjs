/** @file Keep the callback identity control distinct from value equality, another source route, or a partial run. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkExchangeReports} from "../../scripts/lib/candidate-wit-exchange-reports.mjs";
import {addWitExchangeCells,witExchangeKeys} from "../../scripts/lib/candidate-wit-exchange-cells.mjs";
import {addWitImmediateCells,immediateKeys} from "../../scripts/lib/candidate-wit-immediate-cells.mjs";
import {addWitDeliveryCells,witDeliveryKeys} from "../../scripts/lib/candidate-wit-delivery-cells.mjs";

const read=path=>readFileSync(new URL(path,import.meta.url));
const base=JSON.parse(read("../../docs/evidence/candidate-226b7fe8/wit-exchange-local.json"));
test("Workshop task and stream signatures require exact packages, typed errors, close-before-unblock and a real cancellation",()=>{
	const receipt=id=>read("../../docs/evidence/candidate-226b7fe8/"+id+".json");
	const r=JSON.parse(receipt("wit-delivery")),origin=JSON.parse(receipt("wit-exchange")),ledger=JSON.parse(receipt("ledger"));
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>["task","async-iterator","cancellation"].map(s=>"wit-wasi/"+s+"/"+route+"/signature"));
	assert.deepEqual(witDeliveryKeys(r,origin),keys);
	for(const kind of ["future","stream"])assert.equal(sha256(read("../fixtures/candidate-wit-exchange/"+kind+"-delivery.wat.in")),r.fixtures[kind]);
	assert.equal(sha256(read("../../scripts/replay-candidate-wit-delivery.mjs")),r.replay);
	assert.equal(sha256(read("../../scripts/lib/candidate-workshop-delivery-replay.mjs")),r.helper);
	const map=new Map();assert.equal(addWitDeliveryCells(map,{},()=>assert.fail()),0);
	assert.equal(addWitDeliveryCells(map,ledger,receipt),6);assert.deepEqual([...map.keys()],keys);
	const prior=new Map([[keys.at(-1),"existing"]]);assert.throws(()=>addWitDeliveryCells(prior,ledger,receipt));assert.equal(prior.size,1);
	assert.throws(()=>addWitDeliveryCells(new Map(),ledger,()=>receipt("wit-exchange")));
	assert.throws(()=>witDeliveryKeys(r,{...origin,candidate: "substituted"}));
	for(const change of [
		v=>{delete v.routes.reviewed;}
		, v=>{v.routes.ordinary.receipt=v.routes.reviewed.receipt;}
		, v=>{v.upload="different archive";}
		, v=>{v.routes.ordinary.results.cancel.guest=v.routes.ordinary.results.stream.guest;}
		, v=>{for(const q of Object.values(v.routes))q.results.future.observation=-1;}
		, v=>{for(const q of Object.values(v.routes))q.results.cancel.observation=q.results.stream.observation;}
		, v=>{for(const q of Object.values(v.routes))delete q.results["wrong-close-count"];}
		, v=>{for(const q of Object.values(v.routes))q.results["missing-cancel"].diagnostic=q.results["wrong-stream-error"].diagnostic;}
		, v=>{for(const q of Object.values(v.routes))q.results["wrong-stream-import"].diagnostic=q.results["wrong-future-import"].diagnostic;}
	]) {
		const mutated=structuredClone(r);change(mutated);assert.throws(()=>witDeliveryKeys(mutated,origin));
	}
});
test("Workshop immediate signatures need exact archives, typed payloads, recovery and a distinct provider trap",()=>{
	const receipt=id=>read("../../docs/evidence/candidate-226b7fe8/"+id+".json");
	const r=JSON.parse(receipt("wit-immediate")),hosted=JSON.parse(receipt("wit-exchange")),ledger=JSON.parse(receipt("ledger"));
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>["io","eio","declared-error"].map(shape=>"wit-wasi/"+shape+"/"+route+"/signature"));
	assert.deepEqual(immediateKeys(r,hosted),keys);
	assert.equal(sha256(read("../fixtures/candidate-wit-exchange/immediate.wat.in")),r.fixture);
	assert.equal(sha256(read("../../scripts/replay-candidate-wit-immediate.mjs")),r.replay);
	const exact=new Map();assert.equal(addWitImmediateCells(exact,{},()=>assert.fail()),0);
	assert.equal(addWitImmediateCells(exact,ledger,receipt),6);assert.deepEqual([...exact.keys()],keys);
	const conflict=new Map([[keys.at(-1),"already credited"]]);
	assert.throws(()=>addWitImmediateCells(conflict,ledger,receipt));assert.equal(conflict.size,1);
	assert.throws(()=>addWitImmediateCells(new Map(),ledger,()=>receipt("wit-exchange")));
	for(const edit of [
		v=>{v.routes.reviewed.receipt=v.routes.ordinary.receipt;}
		, v=>{delete v.routes.ordinary.results["wrong-io-message"];}
		, v=>{v.routes.reviewed.results.original.observation=-1;}
		, v=>{v.routes.ordinary.results["wrong-message"].guest=v.routes.ordinary.results.original.guest;}
		, v=>{for(const x of Object.values(v.routes))x.results["provider-trap"].diagnostic=x.results["wrong-message"].diagnostic;}
		, v=>{for(const x of Object.values(v.routes))x.results["wrong-import"].diagnostic=x.results["wrong-message"].diagnostic;}
		, v=>{v.upload="hosted on a different run";}
	]) {
		const changed=structuredClone(r);edit(changed);assert.throws(()=>immediateKeys(changed,hosted));
	}
});
test("only the replayed host-object parameter, result and callback positions enter the ledger",()=>{
	const receipt=id=>read("../../docs/evidence/candidate-226b7fe8/"+id+".json");
	const r=JSON.parse(receipt("wit-exchange")),ledger=JSON.parse(receipt("ledger"));
	const keys=["ordinary-source","reviewed-ir"].flatMap(route=>["parameter","result","callback-parameter","callback-result"].map(pos=>"wit-wasi/host-object/"+route+"/"+pos));
	assert.deepEqual(witExchangeKeys(r,base),keys);
	const exact=new Map();assert.equal(addWitExchangeCells(exact,{},()=>assert.fail()),0);
	assert.equal(addWitExchangeCells(exact,ledger,receipt),8);assert.deepEqual([...exact.keys()],keys);
	const conflict=new Map([[keys[7],"previous"]]);assert.throws(()=>addWitExchangeCells(conflict,ledger,receipt));
	assert.deepEqual([...conflict],[[keys[7],"previous"]]);
	assert.throws(()=>addWitExchangeCells(new Map(),ledger,id=>receipt(id==="wit-exchange"?"wit-exchange-local":id)));
	for(const edit of [
		x=>{x.origin.upload--;}
		, x=>{x.routes.reviewed.inner=x.routes.ordinary.inner;}
		, x=>{x.routes.ordinary.hostDomain=x.routes.reviewed.hostDomain="liblb_wit_wasi_host_domain_"+"0".repeat(64)+".so";}
		, x=>{x.routes.reviewed.domainLibrary="0".repeat(64);}
		, x=>{x.routes.ordinary.members--;}
		, x=>{x.routes.reviewed.archive=x.routes.ordinary.archive;}
		, x=>{x.tools.attempt="2";}
		, x=>{x.independent.installedExecutions--;}
		, x=>{x.client.cases.reviewed[1].result=101;}
		, x=>{x.scope="local";}
	]) {
		const changed=structuredClone(r);edit(changed);assert.throws(()=>witExchangeKeys(changed,base));
	}
});
test("WIT Workshop uses the independent review and the executed caller",()=>{
	assert.equal(sha256(read("../fixtures/candidate-wit-exchange/workshop.binding-ir.json")),base.author.historical.review);
	assert.equal(sha256(read("../fixtures/candidate-wit-exchange/application.wat.in")),base.installed.client);
	assert.equal(sha256(read("../fixtures/candidate-wit-exchange/provider.wat.in")),base.installed.provider);
	assert.notEqual(base.installed.guests.echo,base.installed.guests.swap);
	assert.equal(new Set(Object.values(base.installed.guests)).size,6);
	checkExchangeReports(base.author,base.author,base.installed,base.installed,base);
});
test("matching WIT repeats cannot hide a crossed route, an echoed object instead of its peer, or a missing boundary",()=>{
	for(const change of [
		(a,c)=>{c.cases.reviewed[1].result=101;}
		, (a,c)=>{c.cases.ordinary.pop();}
		, (a,c)=>{c.cases.ordinary[4].level=17;}
		, (a,c)=>{c.packages.reviewed.reviewed=null;}
		, (a,c)=>{c.guests.swap=c.guests.echo;}
		, (a,c)=>{c.provider=c.client;}
		, (a,c)=>{c.positions.pop();}
		, (a,c)=>{c.packages.ordinary.runpath="/publisher/lib";}
		, (a,c)=>{a.rows.reviewed.receipt=a.rows.ordinary.receipt;c.packages.reviewed.receipt=a.rows.ordinary.receipt;}
		, (a,c)=>{a.rows.reviewed.archive=a.rows.ordinary.archive;c.packages.reviewed.archive=a.rows.ordinary.archive;}
		, a=>{a.rows.reviewed.tree=a.rows.ordinary.tree;}
	]) {
		const a=structuredClone(base.author),c=structuredClone(base.installed);change(a,c);
		assert.throws(()=>checkExchangeReports(a,structuredClone(a),c,structuredClone(c),base));
	}
	const repeat=structuredClone(base.installed);repeat.cases.reviewed=[];
	assert.throws(()=>checkExchangeReports(base.author,base.author,base.installed,repeat,base));
});
