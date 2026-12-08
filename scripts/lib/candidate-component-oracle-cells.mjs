/** @file Join only positions observed positively in both installed source libraries on the same host and route. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCases,corpusHostCase,corpusLibraries } from "../../tests/fixtures/type-corpus/cases.mjs";
import { corpusCaseSupported } from "../../tests/helpers/type-corpus.mjs";
import { nativeOracleAnswers } from "./candidate-component-oracle.mjs";
import { componentOracleVerifier } from "./candidate-component-oracle-upload.mjs";
import { componentOracleTargets,oracleRoutes } from "./candidate-oracle-handoff.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

/**
 * Build expected terminal statuses from the pinned, host-specific catalog.
 * Negative and compilation-only observations never establish positive positions.
 *
 * @param library - Original Lean library from the corpus.
 */
export function oracleSelectionExpectations(library)
{
	const rows=[],positive=new Set();
	for(const host of componentOracleTargets) for(const c of corpusCases(library))
	{
		const kind=corpusHostCase(c,host).expectation.kind;
		if(!corpusCaseSupported(library,c,host) || kind==="compile-rejection") continue;
		const ok=kind==="lean-oracle"; rows.push([host,c.id,ok ? "matched" : "rejected-as-expected"]);
		if(ok) for(const {shape,positions} of c.coverage) for(const p of positions) positive.add([host,shape,p].join("/"));
	}
	return {rows,positive};
}

/**
 * Admit explicitly signed-off uploads only. A sole library or route may be
 * retained without claiming its sibling's observations. Never double-count.
 *
 * @param exact - Earlier accepted release positions.
 * @param ledger - The immutable candidate and accepted per-selection pins.
 * @param read - Compact receipt reader.
 */
export function addComponentOracleCells(exact,ledger,read)
{
	const pins=ledger.componentOracle??{},pending=new Map(),ids=new Set(),runs=new Set();
	const valid=oracleRoutes.flatMap(route=>corpusLibraries.map(l=>l.id+"-"+route));
	assert.ok(Object.keys(pins).every(k=>valid.includes(k)));
	for(const route of oracleRoutes)
	{
		const selected=[];
		for(const l of corpusLibraries)
		{
			const key=l.id+"-"+route,pin=pins[key]; if(!pin) continue;
			const name="component-oracle-"+key,raw=read(name),r=JSON.parse(raw),h=r.hosted;
			assert.equal(sha256(raw),pin.sha256); assert.equal(ledger.candidate,corpusCandidate);
			assert.deepEqual([r.candidate,r.verifier,r.scope,r.lib,r.route,r.oracle],[corpusCandidate,componentOracleVerifier,"installed-component-oracle",l.id,route,nativeOracleAnswers[l.id]]);
			assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[pin.run,pin.job,1,pin.upload,pin.digest]);
			assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && !ids.has(h.upload)); ids.add(h.upload);
			assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0); assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);
			assert.ok(["success","failure"].includes(h.conclusion)); assert.deepEqual(Object.keys(r.hostFacts).sort(),componentOracleTargets);
			assert.deepEqual(r.copy.archives.map(a=>a.target),componentOracleTargets);
			assert.equal(new Set(r.copy.archives.map(a=>a.runtime)).size,1); runs.add(h.run+"/"+h.job);
			for(const {target,runtime,archive} of r.copy.archives)
			{
				const f=r.hostFacts[target];
				for(const hash of [runtime,archive.sha256,f.inner,f.installed,f.results]) assert.match(hash,/^[a-f0-9]{64}$/u);
				assert.ok(archive.bytes>0 && Number.isSafeInteger(archive.bytes)); assert.match(f.version,target==="php-native" ? /^8\.\d+\.\d+/u : /^42\.0\.1$/u);
			}
			const {rows,positive}=oracleSelectionExpectations(l); assert.deepEqual(r.observations,rows);
			for(const h of [r.copy.model,r.copy.receipt,r.copy.bindingIr,r.copy.source,r.comparison,r.runs,r.hosted.log]) assert.match(h,/^[a-f0-9]{64}$/u);
			selected.push({positive,name,pin});
		}
		if(selected.length!==corpusLibraries.length) continue;
		for(const fact of selected[0].positive)
		{
			if(!selected.every(s=>s.positive.has(fact))) continue;
			const [host,shape,pos]=fact.split("/"),cell=[host,shape,route,pos].join("/");
			assert.ok(!exact.has(cell) && !pending.has(cell),cell);
			pending.set(cell,{evidence: selected[0].name,alsoEvidence: selected[1].name,voComment: selected.at(-1).pin.voComment});
		}
	}
	assert.ok(runs.size<=1,"Selections belong to different original jobs");
	for(const [id,claim] of pending) exact.set(id,claim); return pending.size;
}
