/** @file Correlate the field-specific consumer observations with the original nominal-resource packages. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {checkTicketFieldBrowser,ticketFieldResult} from "./candidate-ticket-field.mjs";

export const fieldParent="7ed5f89b71ec64f71ccba1bfce3e1532e1fca5cf12972e48d80ac77b4a4b0123";
export const fieldSuite="npm-ticket-field",fieldOrigin={verifier: "20e3728759572f76178c8d7f3055baf238de94e8",run: 48190010093,job: 147915047093};
export const fieldFiles={"calls.mjs": "candidate-ticket-field/calls.mjs","calls.d.mts": "candidate-ticket-field/calls.d.mts","typed.mts": "candidate-ticket-field/typed.mts","observer.mjs": "structured-types/tariff-observer.mjs","worker.mjs": "javascript-host-record/worker.mjs","page.mjs": "javascript-host-record/page.mjs"};
/**
 * Require the same real field, installed JS and emitted TS, package bytes and browser behavior on both author routes.
 *
 * @param report - Supplementary report from the authenticated downstream runner.
 * @param parent - Previously accepted two-build receipt, not an arbitrary new package.
 * @param local - Separate installation and relocation on the replay host.
 */
export function checkTicketFieldReceipt(report,parent,local)
{
	assert.equal(sha256(canonicalJson(parent)),fieldParent);
	assert.deepEqual([report.scope,report.verifier,local.scope],["installed-ticket-field",fieldOrigin.verifier,"ticket-field-node-only"]);
	for(const r of [report,local])
	{
		assert.deepEqual([r.schemaVersion,r.candidate,r.parent,r.original],[1,corpusCandidate,fieldParent,parent.hosted]);
		assert.deepEqual(r.rows.map(v=>v.route),["ordinary","reviewed"]);
		for(const k of ["typescript","playwright","compiler"]) assert.equal(r.tools[k],parent.toolchain[k]);
	}
	assert.deepEqual(Object.keys(report.sources).sort(),Object.keys(fieldFiles).sort());assert.deepEqual(report.sources,local.sources);
	for(const h of Object.values(report.sources)) assert.match(h,/^[a-f0-9]{64}$/u);
	for(const [i,row] of report.rows.entries())
	{
		const q=parent.rows[i],loc=local.rows[i];
		for(const k of ["route","sourceTree","component","runtime","receipt","binding"]) assert.deepEqual([row[k],loc[k]],[q[k],q[k]],k);
		const contract={record: "lean:Owned.Bundle",field: "primary",resource: "lean:Owned.Ticket",echo: "lean:Owned.echoRecord"};
		assert.deepEqual([row.contract,loc.contract],[contract,contract]);
		assert.match(loc.placed.emitted,/^[a-f0-9]{64}$/u);assert.notEqual(loc.placed.emitted,report.sources["typed.mts"]);
		assert.deepEqual(row.placed,{relocated: true,emitted: loc.placed.emitted,node: ticketFieldResult(false),typed: ticketFieldResult(false)});
		assert.deepEqual(loc.placed,row.placed);
		assert.deepEqual(row.wasm,[q.core,q.main].sort());checkTicketFieldBrowser(row.browser);
		assert.deepEqual(Object.keys(row.engines).sort(),["chromium","firefox","webkit"]);
		for(const [name,o] of Object.entries(row.engines))
		{assert.equal(o.version,q.consumers.ticket.engines[name].version);checkTicketFieldBrowser(o.observations);}
	}
}
