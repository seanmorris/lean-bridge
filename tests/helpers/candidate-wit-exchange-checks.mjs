/** @file Keep the callback identity control distinct from value equality, another source route, or a partial run. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {sha256} from "../../src/capsule/node.mjs";
import {checkExchangeReports} from "../../scripts/lib/candidate-wit-exchange-reports.mjs";
import {addWitExchangeCells,witExchangeKeys} from "../../scripts/lib/candidate-wit-exchange-cells.mjs";

const read=path=>readFileSync(new URL(path,import.meta.url));
const base=JSON.parse(read("../../docs/evidence/candidate-226b7fe8/wit-exchange-local.json"));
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
