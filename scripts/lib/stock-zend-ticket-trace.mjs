/** @file Requalify raw terminal outer-process and browser observations from each unchanged Ticket application, never reconstructed success facts. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {stockTicketContexts,stockTicketOutput} from "./stock-zend-ticket-results.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Require the real terminal Node status and channels separately from PHP output and browser diagnostics.
 *
 * @param stock - Actual unchanged installed result.
 * @param trace - Independently retained raw per-context observations and candidate identity.
 */
export function checkStockTicketTrace(stock,trace)
{
	assert.equal(trace.candidate,hash({candidate: stock}));assert.equal(trace.events.length,32);let index=0;for(const placement of ["installed","relocated"])for(const context of stockTicketContexts())
	{
		const e=trace.events[index++],{strict,mode,loading,host}=context;assert.deepEqual([e.placement,e.strict,e.mode,e.loading,e.host],[placement,strict,mode,loading,host]);if(host==="Node")
		{
			assert.deepEqual(Object.keys(e).sort(),["exit","host","loading","mode","placement","stderr","stdout","strict"]);assert.equal(e.exit,0);assert.equal(e.stderr,"");assert.equal(e.stdout,JSON.stringify(stockTicketOutput)+"\n");assert.deepEqual(stock.placements[placement].runs.find(r=>r.host===host&&r.strict===strict&&r.mode===mode&&r.loading===loading),{...context,observed: JSON.parse(e.stdout)});
		}else
		{
			assert.deepEqual(Object.keys(e).sort(),["diagnostics","host","loading","mode","observed","placement","requests","strict"]);assert.equal(e.observed,JSON.stringify(stockTicketOutput));assert.deepEqual(e.diagnostics,[]);assert.deepEqual(stock.placements[placement].browser.find(r=>r.strict===strict&&r.mode===mode&&r.loading===loading),{...context,requests: e.requests,diagnostics: e.diagnostics});
		}
	}
}
/**
 * Reopen each raw file written during application execution, including the candidate recorded before validation.
 *
 * @param parts - Durable observation directory owned by the original fresh run.
 * @param stock - Successful actual installed result, unchanged since recording.
 */
export async function readStockTicketTrace(parts,stock)
{
	const names=Array.from({length: 33},(_,i)=>String(i).padStart(3,"0")+".json");await assertTrialNames(parts,names);const rows=[];for(const name of names)
	{
		const raw=await readFile(join(parts,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));rows.push(v);
	}const candidate=rows.pop();assert.deepEqual(candidate,{candidate: stock});const trace={candidate: hash(candidate),events: rows};checkStockTicketTrace(stock,trace);return trace;
}
