/** @file Bind fresh managed exchange executions to the exact six releases and their independent installer controls. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkHistoricalTicketInstalls} from "./managed-ticket-control-inventory.mjs";
import {successorExchangeObservation} from "./successor-exchange-observations.mjs";
/**
 * Check rebuilt packages and caller outcomes. Local app compiler outputs may vary between toolchains.
 *
 * @param previous - Pinned historical exchange receipt.
 * @param control - Independent local installs of the historical archives.
 * @param r - Authenticated repaired job, packages and consumer reports.
 */
export function repairedManagedTicketPositions(previous,control,r)
{
	assert.equal(sha256(control),"1b7694fb539105fa96ca4275fd7100baf8b4591bd6ff02f31626e68385724cef");
	const old=JSON.parse(previous),local=JSON.parse(control);checkHistoricalTicketInstalls(previous,local);
	assert.deepEqual([r.run,r.job,r.log],[48998777130,150710213395,"cd6ca981c52c7ac2d396c44692bf4c43c2d3b30f7b0f6e87615cc35f853830df"]);
	assert.deepEqual(r.packed,old.packed);
	const now=successorExchangeObservation("managed",r,true),before=successorExchangeObservation("managed",old);
	assert.deepEqual(now,before);
	for(const [route,groups] of Object.entries(local.rows))for(const [group,record] of Object.entries(groups))
	{
		const a=record.rows[route],b=r.fields.reports[group].rows[route];
		for(const k of ["archive","component","receipt","resolution","tree"])assert.deepEqual(a[k],b[k]);
		for(const [h,f] of Object.entries(a.facts))
			assert.deepEqual([b.facts[h].program,b.facts[h].runs],[f.program,f.runs]);
	}
	return now.positions;
}
