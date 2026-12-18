/** @file Preserve and requalify the actual raw outer-process and browser observations emitted by each fresh Gauge installation. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {assertTrialNames} from "./candidate-trial-handoff.mjs";
import {stockGaugeContexts,stockGaugeExpected} from "./stock-zend-gauge-results.mjs";
const hash=v=>sha256(canonicalJson(v));
/**
 * Require complete terminal outer Node stdout/stderr/status as well as PHP results, browser diagnostics and actual requests.
 *
 * @param stock - Unchanged actual final stock application result.
 * @param trace - Independently retained raw observations, not a reconstructed successful transcript.
 */
export function checkStockGaugeTrace(stock,trace)
{
	assert.equal(trace.candidate,hash({candidate: stock}));assert.equal(trace.events.length,8);let i=0;for(const placement of ["installed","relocated"])for(const context of stockGaugeContexts())
	{
		const e=trace.events[i++];assert.deepEqual([e.placement,e.host,e.mode],[placement,context.host,context.mode]);if(context.host==="Node")
		{
			assert.deepEqual(Object.keys(e).sort(),["exit","host","mode","placement","stderr","stdout"]);assert.equal(e.exit,0);assert.equal(e.stderr,"");assert.deepEqual(JSON.parse(e.stdout),stockGaugeExpected);assert.deepEqual(stock.placements[placement].runs.find(r=>r.host==="Node"&&r.mode===context.mode),{...context,...JSON.parse(e.stdout)});
		}else
		{
			assert.deepEqual(Object.keys(e).sort(),["diagnostics","host","mode","observed","placement","requests"]);assert.deepEqual(e.observed,stockGaugeExpected);assert.deepEqual(e.diagnostics,[]);assert.deepEqual(stock.placements[placement].browser.find(r=>r.mode===e.mode),{mode: e.mode,requests: e.requests,diagnostics: e.diagnostics});
		}
	}
}
/**
 * Reopen the original per-context raw files and unaccepted candidate written during the actual run; never synthesize missing process facts.
 *
 * @param parts - Actual fresh runner's durable observation directory.
 * @param stock - Actual unchanged successful stock result to which the raw candidate must agree.
 */
export async function readStockGaugeTrace(parts,stock)
{
	const names=Array.from({length: 9},(_,i)=>String(i).padStart(3,"0")+".json");await assertTrialNames(parts,names);const rows=[];for(const name of names)
	{
		const raw=await readFile(join(parts,name)),v=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(v));rows.push(v);
	}const candidate=rows.pop();assert.deepEqual(candidate,{candidate: stock});const trace={candidate: hash(candidate),events: rows};checkStockGaugeTrace(stock,trace);return trace;
}
