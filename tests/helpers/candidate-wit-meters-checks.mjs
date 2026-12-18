/** @file Guard the WIT guest-owned record control against crossed routes, substitute consumers and missing executions. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {meterReports} from "../../scripts/lib/candidate-wit-meters-replay.mjs";
import {addWitMeterCells,witMeterKeys} from "../../scripts/lib/candidate-wit-meter-cells.mjs";
import {readFileSync} from "node:fs";
import {pairDeploymentIds,readPairDeployment} from "../../scripts/lib/candidate-wit-pair.mjs";
import {readWitReturnDeployment,witReturnIds} from "../../scripts/lib/candidate-wit-return-deployment.mjs";
import {readWitCallbackDeployment,witCallbackIds} from "../../scripts/lib/candidate-wit-callback-deployment.mjs";

test("relocated Workshop checks release during callback, re-entry, typed failure and retry only at the declared parameter",()=>{
	const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	const r=JSON.parse(read("wit-callback-deployment")),origin=JSON.parse(read("wit-exchange"));
	assert.deepEqual(readWitCallbackDeployment(read),["wit-wasi/callback/ordinary-source/parameter","wit-wasi/callback/reviewed-ir/parameter"]);
	for(const [file,digest] of Object.entries(r.sources))assert.equal(sha256(readFileSync(new URL("../../"+file,import.meta.url))),digest);
	for(const change of [
		x=>{delete x.routes.reviewed;}
		, x=>{x.routes.ordinary.archive=x.routes.reviewed.archive;}
		, x=>{x.routes.ordinary.cases.swap=x.routes.ordinary.cases.echo;}
		, x=>{x.routes.reviewed.cases["wrong-type"].diagnostic="another resource failed";}
		, x=>{x.routes.ordinary.cases["wrong-count"].consumer=x.routes.ordinary.cases.echo.consumer;}
		, x=>{delete x.routes.reviewed.cases["wrong-count"];}
		, x=>{x.scope="callback-result";}
	]){
		const v=structuredClone(r);change(v);assert.throws(()=>witCallbackIds(v,origin));
	}
});

for(const [name,shape] of [["wit-closure-deployment","closure"],["wit-uint64-deployment","uint64"]])
	test(name+" checks type, value and recovery before supplementing exactly two result positions",()=>{
		const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
		const fn=shape==="closure",r=JSON.parse(read(name)),o=JSON.parse(read(fn?"wit-meters":"wit-exchange")),prior=JSON.parse(read("wit-delivery"));
		assert.deepEqual(readWitReturnDeployment(name,read),["ordinary-source","reviewed-ir"].map(p=>"wit-wasi/"+shape+"/"+p+"/result"));
		if(fn)assert.equal(sha256(readFileSync(new URL("../fixtures/candidate-wit-meters/closure-lifecycle.wat.in",import.meta.url))),r.source);
		for(const change of [
			x=>{delete x.routes.reviewed;}
			, x=>{x.routes.ordinary.receipt=x.routes.reviewed.receipt;}
			, x=>{x.routes.reviewed.cases[fn?"captured":"cancel"].output="19";}
			, x=>{x.routes.ordinary.cases[fn?"wrong-closed":"signed"].diagnostic="wrong error";}
			, x=>{delete x.routes.reviewed.cases[fn?"wrong-closure":"truncated"];}
			, x=>{x.routes.ordinary.cases[fn?"wrong-value":"truncated"].guest=x.routes.ordinary.cases[fn?"wrong-closed":"signed"].guest;}
		]) {
			const bad=structuredClone(r);change(bad);assert.throws(()=>witReturnIds(name,bad,o,prior));
		}
	});

test("relocated Pair fields and the duplicateSample argument have separate position and rejection evidence",()=>{
	const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	const v=JSON.parse(read("wit-pair-deployment")),original=JSON.parse(read("wit-meters"));
	assert.equal(sha256(readFileSync(new URL("../fixtures/candidate-wit-meters/pair-values.wat.in",import.meta.url))),v.source);
	const ids=readPairDeployment(read);
	assert.deepEqual(ids,["ordinary-source","reviewed-ir"].flatMap(p=>["wit-wasi/bytes/"+p+"/field","wit-wasi/bytes/"+p+"/parameter","wit-wasi/nat/"+p+"/field"]));
	for(const change of [
		x=>{delete x.routes.ordinary.cases["canonical-one"];}
		, x=>{x.routes.reviewed.receipt=x.routes.ordinary.receipt;}
		, x=>{x.routes.reviewed.cases.wide.value=601;}
		, x=>{x.routes.ordinary.cases.noncanonical={value: 1001};}
		, x=>{x.routes.ordinary.cases.noncanonical.diagnostic="guest assertion failed";}
		, x=>{x.routes.reviewed.cases["input-sign"]=x.routes.reviewed.cases["sample-sign"];}
		, x=>{x.routes.ordinary.cases.carry64.guest=x.routes.reviewed.cases.wide.guest;}
	]){
		const b=structuredClone(v);change(b);assert.throws(()=>pairDeploymentIds(b,original));
	}
});

const baseline=JSON.parse(await readFile(new URL("../../docs/evidence/candidate-226b7fe8/wit-meters-local.json",import.meta.url)));
test("WIT meter comparison requires both source routes and both independently built installations",()=>{
	const args=[baseline.author,baseline.author,baseline.installed,baseline.installed,baseline].map(x=>structuredClone(x));
	meterReports(...args);
	for(const change of [
		x=>{x[1].rows.ordinary.archive=x[1].rows.reviewed.archive;}
		, x=>{for(const c of x.slice(2,4))delete c.cases.ordinary.peerFirst;}
		, x=>{for(const c of x.slice(2,4))c.packages.ordinary.runpath="/publisher/lib";}
		, x=>{for(const c of x.slice(2,4))c.packages.ordinary.hostDomain=c.packages.ordinary.hostDomain.replace("6838","7891");}
		, x=>{for(const c of x.slice(2,4))for(const p of Object.values(c.packages))p.hostDomain="native.so";}
		, x=>{for(const c of x.slice(2,4))c.guests.solo=c.guests.peers;}
		, x=>{for(const c of x.slice(0,2))c.rows.reviewed.configuration=c.rows.ordinary.configuration;}
		, x=>{for(const c of x.slice(0,2))c.profile="native-wit-canonical-task-v1";}
		, x=>{for(const c of x.slice(2,4))c.client="0".repeat(64);}
	]) {
		const altered=structuredClone(args);change(altered);assert.throws(()=>meterReports(...altered));
	}
});
test("WIT meter inputs match the independent archived review and the executed caller",async()=>{
	const asset=name=>readFile(new URL("../fixtures/candidate-wit-meters/"+name,import.meta.url));
	assert.equal(sha256(await asset("public.binding-ir.json")),baseline.author.historicalReview.sha256);
	assert.equal(sha256(await asset("application.wat.in")),baseline.installed.client);
});
test("only the two guest-owned fields are backed by the exact moved WIT launchers",()=>{
	const read=id=>readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/"+id+".json",import.meta.url));
	const ledger=JSON.parse(read("ledger")),r=JSON.parse(read("wit-meters")),keys=["wit-wasi/host-object/ordinary-source/field","wit-wasi/host-object/reviewed-ir/field"];
	assert.deepEqual(witMeterKeys(r,baseline),keys);
	const exact=new Map();assert.equal(addWitMeterCells(exact,{},()=>assert.fail()),0);
	assert.equal(addWitMeterCells(exact,ledger,read),2);assert.deepEqual([...exact.keys()],keys);
	const conflict=new Map([[keys[1],"prior"]]);assert.throws(()=>addWitMeterCells(conflict,ledger,read));assert.deepEqual([...conflict],[[keys[1],"prior"]]);
	for(const edit of [
		a=>{a.origin.upload--;}
		, a=>{a.independent.installedExecutions--;}
		, a=>{a.scope="local";}
		, a=>{a.routes.peer.inner=a.routes.ordinary.inner;}
		, a=>{a.routes.reviewed.domainLibrary="0".repeat(64);}
		, a=>{a.routes.ordinary.hostDomain=baseline.installed.packages.ordinary.hostDomain;}
		, a=>{a.routes.ordinary.archive=a.routes.reviewed.archive;}
		, a=>{a.routes.reviewed.members--;}
		, a=>{delete a.routes.reviewed;}
	]) {
		const changed=structuredClone(r);edit(changed);assert.throws(()=>witMeterKeys(changed,baseline));
	}
	assert.throws(()=>addWitMeterCells(new Map(),ledger,id=>read(id==="wit-meters"?"wit-meters-local":id)));
	const stale=structuredClone(ledger);stale.witMeterFields.voComment--;assert.throws(()=>addWitMeterCells(new Map(),stale,read));
});
