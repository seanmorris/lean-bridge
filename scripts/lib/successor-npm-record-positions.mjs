/** @file Derive installed proof/record positions without granting result-only packages an input witness. */
import assert from "node:assert/strict";
import {nestedCheckedRecordNpmRoutes} from "../../tests/helpers/nested-checked-record-npm-fixture.mjs";
import {checkDependentBrowserRun,dependentBrowsers} from "./candidate-dependent-contract.mjs";
import {checkNestedBrowserSelection} from "./candidate-nested-browser-cells.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {checkFieldResolution} from "./successor-npm-field-positions.mjs";
import {nestedNamedSelection,nestedPackage} from "./successor-npm-nested-contract.mjs";

const digest=v=>assert.match(v,/^[a-f0-9]{64}$/u);
/**
 * Count only observations at public sites corroborated by the archived interface,
 * downstream installations and every browser execution. Used independently of origin so
 * historical archives can check the reader without qualifying a successor position.
 *
 * @param suite - Separate uploaded contract.
 * @param r - Public-name client report reconciled with the original product records.
 */
export function installedRecordRows(suite,r)
{
	assert.ok(["nested-records","direct-proof"].includes(suite));const nested=suite==="nested-records",pkg=nested?nestedPackage:"direct-proof-erasure";
	assert.equal(r.schemaVersion,1);assert.deepEqual(r.rows.map(v=>v.route),nested?nestedCheckedRecordNpmRoutes:["ordinary","reviewed"]);
	const ids=[];for(const row of r.rows)
	{
		const {route,build,facts,clients}=row,path=route.startsWith("ordinary")?"ordinary-source":"reviewed-ir",full=route.endsWith("-full");
		const js=clients.profiles["node-javascript"],ts=clients.profiles["node-typescript"];
		assert.deepEqual(Object.keys(clients.profiles).sort(),[...npmContractProfiles].sort());
		assert.equal(clients.original,r.sources.caller);digest(clients.source);digest(row.original);
		assert.deepEqual([facts.component,facts.runtime,facts.receipt,facts.ir,facts.binding],[build.componentArchiveSha256,build.runtimeArchiveSha256,build.receiptSha256,build.bindingIrFileSha256,build.bindingIrSha256]);
		assert.deepEqual([ts.component,ts.runtime,ts.receiptSha256,ts.declarationsSha256,ts.relocated,js.relocated],[facts.component,facts.runtime,facts.receipt,facts.declarations,true,true]);
		assert.deepEqual(ts.resolved,js.resolved);assert.match(js.node,/^v22\.\d+\.\d+$/u);assert.equal(js.node,ts.node);checkFieldResolution(pkg,js.resolved,facts,[]);
		const selection=nested?nestedNamedSelection(full?"nested-full":"nested-result-only",path):null;
		const outcome=nested?selection.outcome:{checks: 1005,rejections: 4};assert.deepEqual(js.observation,outcome);
		assert.deepEqual(facts.positions,nested?selection.positions:["parameter","signature"]);
		for(const profile of dependentBrowsers)
		{
			const realm=clients.profiles[profile],framework=realm.browser.framework;assert.equal(framework.length,profile==="browser-react"?3:0);
			checkFieldResolution(pkg,realm.resolved,facts,framework);
			for(const name of [pkg,"@lean-bridge/runtime"])assert.deepEqual(realm.resolved.packages[name],js.resolved.packages[name]);
			checkDependentBrowserRun(profile,realm,facts,(o,host)=>{
				assert.match(o.hostVersion,/^\d+\.\d+/u);
				assert.deepEqual(o,{schemaVersion: 1,profile: host,module: pkg,realm: host==="browser-worker"?"dedicated-worker":"window",results: outcome,hostVersion: o.hostVersion});
			});
		}
		if(nested)
		{
			checkNestedBrowserSelection({...row,typescript: ts,positions: facts.positions},r.candidate);
			if(!full)
			{assert.ok(!Object.hasOwn(row,"fin"));continue;}
			const {contract,typed}=row.fin;
			assert.deepEqual(contract,{record: "lean:NestedCheckedRecords.Packet",field: "digit",bound: "10",site: "lean:NestedCheckedRecords.first"});
			assert.deepEqual([typed.component,typed.runtime,typed.receiptSha256,typed.declarationsSha256,typed.relocated,typed.resolved,typed.sourceSha256,typed.compilerSha256],[facts.component,facts.runtime,facts.receipt,facts.declarations,true,js.resolved,r.sources.fin,ts.compilerSha256]);
			assert.deepEqual(typed.result,{accepted: 10,unchanged: 10,refused: ["-1","10"],recovered: "11",outputDigits: ["0","0"]});
		}
		else
		{
			assert.deepEqual([row.accepted.producerCommit,row.accepted.route,row.accepted.profiles,row.accepted.browserProfiles,row.accepted.executions,build.erasedProofs,build.runtimeParameters],[r.candidate,route,npmContractProfiles,3,2,2,1]);
			assert.deepEqual([row.accepted.checks,row.accepted.rejections,ts.sourceSha256],[1005,4,r.sources.typed]);
			assert.deepEqual(ts.result,{arity: 1,values: [0,1,0x7fffffff,0xffffffff],rejected: 4,recovered: 42});digest(row.tap);digest(row.report);
		}
		const sites=nested?[["proof","field"],["checked-record","parameter"],["checked-record","result"],["checked-record","field"],["fin","field"]]:[["proof","parameter"],["proof","signature"]];
		for(const host of npmContractProfiles)for(const [shape,site] of sites)ids.push([host,shape,path,site].join("/"));
	}
	assert.equal(new Set(r.rows.map(v=>v.facts.component)).size,r.rows.length);
	assert.equal(new Set(r.rows.map(v=>v.facts.runtime)).size,1);assert.equal(new Set(ids).size,nested?50:20);return ids.sort();
}
