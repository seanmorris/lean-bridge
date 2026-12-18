/** @file Tie task/cancellation observations in two releases to the original identity-preserving Workshop packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {deliverySources} from "./candidate-workshop-delivery-receipt.mjs";
import {workshopInstalledPositions} from "./successor-workshop-object-positions.mjs";
import {checkWorkshopSettlement,plainSettlementEntry} from "./successor-workshop-settlement.mjs";

/**
 * Both hosted installations per route must agree with new installs of those exact archives.
 * Do not credit other effects or an iterator: these callers exercise a cancellable task.
 *
 * @param parent - Independently verified fixed-product Workshop package receipt.
 * @param report - Original, logged hosted observations from the separate settlement suite.
 * @param local - Independent installs and relocated public caller results.
 */
export function workshopSettlementPositions(parent,report,local)
{
	assert.equal(workshopInstalledPositions(parent).length,40);assert.match(report.verifier,/^[a-f0-9]{40}$/u);
	assert.deepEqual([report.schemaVersion,report.scope,report.product,report.parent,report.parentHosted,report.toolchain],[1,"successor-stock-workshop-settlements",workshopPackageProduct,sha256(canonicalJson(parent)),parent.hosted,parent.toolchain]);
	assert.deepEqual(report.sources,deliverySources);assert.equal(report.plainEntry,plainSettlementEntry);
	const order=["ordinary","reviewed"].flatMap(route=>["first","second"].map(pass=>[route,pass]));
	assert.deepEqual(report.rows.map(v=>[v.route,v.pass]),order);assert.deepEqual(local.map(v=>[v.route,v.pass]),order);
	const ids=[];
	for(const [i,row] of report.rows.entries())
	{
		const peer=parent.rows[Math.floor(i/2)],replay=local[i],{route,pass,named,react,api}=row;
		assert.deepEqual([row.receipt,row.component,row.runtime],[peer.receipt,peer.component,peer.runtime]);
		assert.deepEqual([replay.receipt,replay.component,replay.runtime,replay.api,replay.react],[row.receipt,row.component,row.runtime,api,react]);
		assert.deepEqual(api,{name: "map_box",source: "Workshop.mapBox",resultMode: "promise",publicIr: peer.publicIr,declarations: peer.declarations});
		checkWorkshopSettlement(named,peer,replay.node,replay.react);
		for(const [engine,e] of Object.entries(peer.engines))assert.equal(named.browsers.react.first[engine].version,e.version);
		if(pass==="second")
		{
			assert.deepEqual(report.rows[i-1],{...row,pass: "first"});
			for(const p of npmContractProfiles)for(const s of ["task","cancellation"])ids.push([p,s,route==="ordinary"?"ordinary-source":"reviewed-ir","signature"].join("/"));
		}
	}
	assert.equal(new Set(ids).size,20);return ids.sort();
}
