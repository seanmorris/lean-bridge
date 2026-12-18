/** @file Evidence for the nominal Fin field exercised by the installed wasm32 PHP Tile clients. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {directFinRoutes} from "./candidate-direct-fin.mjs";
import {zendFinTuples} from "./candidate-zend-direct-fin.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {verifyZendCallbackSuite} from "./candidate-zend-callback-cells.mjs";

const host="php-wasm",id="lean:ReviewedCallbacks.Tile";
const nat={kind: "primitive",name: "nat"},named={kind: "named",id},list={kind: "apply",constructor: "list",arguments: [named]};
const fields=["digit","count"].map(name=>({name,type: nat})),refinement={kind: "record",fields: [{kind: "fin",bound: "5"},null]};
const controls=["mixed-closure-input","mixed-closure-input-refusal","mixed-closure-input-recovery","mixed-closure-result"];
const expected=controls.map((control,i)=>({control,outcome: i===1?"refused":"accepted"}));
const sites=[["tiles",list,nat],["tileMaker",nat,named]];
const one=(xs,where)=>{assert.equal(xs.length,1,where);return xs[0];};
export const tileFieldContract={record: id,field: "digit",bound: "5",sibling: "count",input: "lean:ReviewedCallbacks.tiles",output: "lean:ReviewedCallbacks.tileMaker"};

/**
 * Trace both public closure signatures to the compiled nominal field.
 *
 * @param model - Shipped wasm32 component model.
 */
export function checkZendTileFieldModel(model)
{
	const ir=model.bindingIr,graph=model.copiedGraph;
	assert.deepEqual([model.profile,model.pointerBits],["php-wasm-copied-v1",32]);
	const tile=one(ir.types.filter(t=>t.id===id),id);
	assert.deepEqual([tile.kind,tile.representation,tile.source.declaration],["record","copied","ReviewedCallbacks.Tile"]);
	assert.deepEqual(tile.fields.map(({name,type})=>({name,type})),fields);
	assert.deepEqual(tile.source.extensions["lean-lang.org/nominal-refinements"],refinement);
	assert.deepEqual(one(graph.types.filter(t=>t.id===id),id),{id,kind: "record",fields});
	assert.deepEqual(one(graph.nominalRefinements.filter(t=>t.id===id),id).refinement,refinement);
	for(const [name,input,output] of sites)
	{
		const bindingId="lean:ReviewedCallbacks."+name,select=xs=>one(xs.filter(t=>t.bindingId===bindingId),bindingId);
		const d=one(ir.declarations.filter(t=>t.id===bindingId),bindingId),abi=select(graph.exports),exp=select(model.exports);
		assert.deepEqual([d.source.declaration,exp.name,exp.symbol],[bindingId.slice(5),bindingId.slice(5),abi.symbol+"_lean"]);
		assert.equal(d.result.type.kind,"named");assert.deepEqual(abi.result,d.result.type);
		const cb=d.result.type.id,t=one(ir.types.filter(t=>t.id===cb),cb),g=one(graph.callbacks.filter(t=>t.id===cb),cb);
		assert.equal(t.kind,"callback");assert.deepEqual([t.callable.parameters.map(p=>p.type),t.callable.result.type,g.parameters,g.result],[[input],output,[input],output]);
	}
	return tileFieldContract;
}

/**
 * Require every installed configuration to exercise all four field controls.
 *
 * @param executions - Public caller observations keyed by configuration.
 */
export function checkZendTileExecutions(executions)
{
	assert.deepEqual(executions.map(x=>x.at).sort(),zendFinTuples);
	for(const x of executions)
	{
		assert.deepEqual([x.observation.word_bits,x.observation.php],[32,"8.4.1"]);
		assert.deepEqual(x.observation.probes.filter(v=>controls.includes(v.control)),expected,x.at);
	}
}

/**
 * Producer and independent records already pinned for callbacks also identify these exact field calls.
 *
 * @param parent - Authenticated Fin callback receipt.
 * @param verification - Separate reinstall job summary.
 */
export function zendTileWitness(parent,verification)
{
	assert.equal(parent.candidate,corpusCandidate);verifyZendCallbackSuite(parent,"fin");
	assert.equal(sha256(canonicalJson(parent)),verification.receipts.fin);
	const builds=directFinRoutes.flatMap(route=>["first","second"].map(pass=>{
		const {release,clients}=parent.routes[route].trials[pass];
		const records=clients[host].rows.map(row=>{
			if(row.id==="boundary")checkZendTileExecutions(row.executions);
			const file=["fin",route,pass,row.id].join("-")+".json";
			const f=one(parent.fresh.filter(r=>r.file===file),file);
			assert.deepEqual([f.original,f.receipt],[row.record,release.receipt]);
			return {client: row.id,source: row.source,original: row.record,fresh: f.sha256};
		});
		return {route,pass,upload: parent.hosted.uploads[route].id,model: release.model,binding: release.binding,receipt: release.receipt,records};
	}));
	const {run,job,artifact,digest}=verification;
	return {
		candidate: corpusCandidate
		, scope: "independently-installed-php-wasm-fin-field"
		, parent: verification.receipts.fin
		, verification: {run,job,artifact,digest}
		, contract: tileFieldContract
		, controls: expected
		, executions: zendFinTuples
		, builds
	};
}
/**
 * Admit only the two nominal field positions, after checking all collisions.
 *
 * @param exact - Positions already admitted.
 * @param ledger - Candidate evidence pins.
 * @param read - Read a named committed receipt.
 */
export function addZendTileCells(exact,ledger,read)
{
	const pin=ledger.zendTileField;if(!pin)return 0;
	const v=read("zend-callback-reinstall"),p=read("zend-callback-fin"),w=read("zend-tile-field");
	assert.equal(ledger.candidate,corpusCandidate);assert.equal(sha256(v),"c222611bdbae6c0a8840b7d140b9e181415bc435894f0498e793ad3abce73f21");
	assert.equal(sha256(p),JSON.parse(v).receipts.fin);assert.equal(sha256(w),pin.sha256);
	assert.deepEqual(pin,{sha256: "57400bb1e54b94d085d3997ced0f1a9dbd26c735db97a366045a8e2c5d04de46",voComment: 6384});
	assert.equal(w.toString(),canonicalJson(zendTileWitness(JSON.parse(p),JSON.parse(v))));
	const keys=directFinRoutes.map(route=>[host,"fin",route,"field"].join("/"));
	for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: "zend-tile-field",voComment: pin.voComment});
	return keys.length;
}
