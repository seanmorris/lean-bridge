/** @file Credit a nominal Ticket stored in a record only when its installed clients distinguish the field. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {checkTicketFieldBrowser,ticketFieldResult} from "./candidate-ticket-field.mjs";
import {checkExchangeNpmClient} from "./successor-npm-exchange-clients.mjs";
import {npmContractProfiles} from "./candidate-npm-contracts.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {exchangeParents} from "./repaired-npm-exchange-controls.mjs";
import {namedExchangePositions} from "./successor-npm-exchange-positions.mjs";
import {compareRepairedExchanges} from "./repaired-npm-exchange-deliveries.mjs";
export const ticketFieldCallerPin="ea7e785dfd18dd707457eed42ed40c0098a60ed60c8e34100d2be06a7e933cce";
/**
 * Tie field-specific outcomes to the two exact installed npm packages, not the parent's direct Ticket calls.
 *
 * @param old - Earlier authenticated npm exchange receipt.
 * @param donor - Exact release providing the ordinary and reviewed components.
 * @param caller - Pinned field-specific public programs and expected nominal declaration.
 * @param r - Independent field calls from new installs.
 * @param control - The previous product can be rehearsed but must yield no release credit.
 */
export function installedTicketFieldPositions(old,donor,caller,r,control)
{
	assert.equal(sha256(old),exchangeParents.ticket);assert.equal(sha256(caller),ticketFieldCallerPin);
	const p=JSON.parse(donor),reference=JSON.parse(caller).report;
	if(control)
	{assert.equal(sha256(donor),exchangeParents.ticket);namedExchangePositions("ticket",p);}
	else
	{assert.deepEqual(compareRepairedExchanges(old,p),p.deliveries);assert.equal(p.candidate,workshopPackageProduct);}
	assert.deepEqual([p.suite,r.scope,r.product,r.donor,r.hosted,r.sources],["ticket",control?"historical-ticket-field-installs":"repaired-ticket-field-installs",p.candidate,sha256(donor),p.hosted,reference.sources]);
	assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);const ids=[];
	for(const [i,row] of r.rows.entries())
	{
		const f=p.rows[i],node=ticketFieldResult(false),engines=row.browsers.react.first;
		assert.deepEqual([row.receipt,row.contract],[f.receipt,reference.rows[i].contract]);assert.deepEqual([row.named.node,row.named.typed,row.named.relocated],[node,node,true]);
		assert.equal(row.named.emitted,reference.rows[i].placed.emitted);
		for(const x of Object.values(engines))
		{assert.match(x.version,/^\d+(?:\.\d+)+$/u);checkTicketFieldBrowser(x.observations);}
		const react=p.named.rows[row.route].ticket.browsers.react,report={installedBytes: [f.core,f.main].sort(),sourceHashes: r.sources};
		checkExchangeNpmClient({node: row.named,receipt: row.receipt,browsers: row.browsers},{facts: f,node: row.named,react,pkg: "owned-aggregates",report,engines,plainEntry: "585f111e1c12e6f1c3b351d14e47ca7b9b198788921fac9637634f7261d0ded4"});
		for(const h of npmContractProfiles)ids.push([h,"resource",i?"reviewed-ir":"ordinary-source","field"].join("/"));
	}
	assert.equal(new Set(ids).size,10);return control?[]:ids.sort();
}
