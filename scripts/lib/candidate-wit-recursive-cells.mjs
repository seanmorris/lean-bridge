/** @file Admit recursive and nested-alias cases only from the two original relocated Wasmtime builds. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeRecursiveCallableReviewedIr} from "../../tests/helpers/native-recursive-callable-fixture.mjs";
import {witRecursiveResultFaultModes} from "../../tests/helpers/wit-recursive-callable-malformed.mjs";
import {corpusCandidate as candidate} from "./candidate-npm-corpus.mjs";
import {portableRecursiveContract} from "./candidate-portable-recursive.mjs";
const hash=v=>sha256(canonicalJson(v)),name="wit-recursive",routes=["ordinary-source","reviewed-ir"];
/**
 * Register verified positions for recursive and nested-alias Wasmtime positions.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addWitRecursiveCells(exact,ledger,read)
{
	const pin=ledger.witRecursive;if(!pin)return 0;const raw=read(name),r=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);assert.ok(Number.isSafeInteger(pin.voComment)&&pin.voComment>0);
	const {verifier,suite,test,rows}=r;assert.deepEqual([ledger.candidate,r.candidate,verifier,suite,r.scope,r.schemaVersion],[candidate,candidate,"3b11681798269c148e98824cd550933a2b38d45e","wit-recursive-callable-package","relocated-wasmtime-recursive-and-alias",1]);
	assert.equal(hash(r.inputs),"4d593a6fa3958463e70f37f455602eca59b969798cdc62edf9e5e5d0b2919bd8");assert.equal(test,r.inputs["tests/"+suite+".test.mjs"]);
	assert.deepEqual(r.hosted,pin.hosted);assert.deepEqual(r.hosted,{run: 48247432973,job: 148109279843,attempt: 1,upload: 16257351783,bytes: 128278260,digest: "sha256:05bcf491d71a8d99599029617c69632629d0cc1e38dc428604573964438f6951"});
	assert.equal(r.log,pin.log);assert.equal(r.log,"6e3126f7fc79b4a770b057fa187ab0a1d5897a4c6a72d74c53202a4323b75414");
	assert.equal(hash(r.trees),"d2790c100689ec1c6067c1f8561ddb296d9fe417b47eb2820e630bb17bc8be22");assert.equal(hash(r.programs),"bb4e4d96505db390c61cbaf993efe3186e601afbfab37270be1016e976422677");
	assert.equal(hash(r.originals),"b9ca201b613f0b979babcf49cff5e484f44dba95d29ee53476de526e83f542c2");
	assert.equal(hash({candidate,verifier,suite,test,rows}),r.comparison);assert.equal(r.comparison,pin.comparison);
	assert.equal(r.comparison,"df9bb037b7d9ddd0ab7dbd63c20641a331887f3fb1a918e78d02eaec0eea20a5");
	assert.deepEqual(rows.map(v=>v.path),routes);assert.equal(rows[0].runtime,rows[1].runtime);assert.notEqual(rows[0].tree,rows[1].tree);assert.notEqual(rows[0].archive.sha256,rows[1].archive.sha256);
	const keys=[],contract=portableRecursiveContract(nativeRecursiveCallableReviewedIr());
	for(const row of rows)
	{
		assert.equal(row.tree,r.trees[row.path]);assert.deepEqual(row.contract,contract);assert.deepEqual(row.programs,r.programs);assert.equal(row.documentation.stdout,"branch(leaf(42))\n");assert.ok(row.documentation.verbatim);
		assert.deepEqual([row.values.checks,row.values.callbacks,row.values.rejections,row.values.releases,row.values.aliases],[8546,758,540,110,2]);assert.equal(row.typed.independentResult,true);
		for(const [k,p] of Object.entries(row.probes))
		{assert.equal(p.sourceSha256,row.programs[k==="boundary.so"?"boundary":k]);assert.match(p.executableSha256,/^[a-f0-9]{64}$/u);}
		assert.equal(Object.keys(row.libraries).length,6);for(const n of ["lib/libwasmtime.so","lib/libstructured_wasmtime.so","lib/libleanshared.so"])assert.match(row.libraries[n].sha256,/^[a-f0-9]{64}$/u);
		assert.deepEqual(row.faults,witRecursiveResultFaultModes.map(mode=>({mode,outputUnchanged: true,runtimeRetired: !mode.startsWith("limit-"),twoSessionsChecked: true})));
		for(const [shape,positions] of [["recursive",contract.recursive],["alias",["callback-parameter","callback-result"]]])for(const p of positions)keys.push(["wit-wasi",shape,row.path,p].join("/"));
	}
	for(const k of keys)assert.ok(!exact.has(k),k);for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
