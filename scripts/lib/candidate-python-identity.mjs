/** @file Accept only the two direct Python function positions, separately from the earlier ten-host receipt. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { directIdentityPositions,identityRoutes } from "./candidate-callable-identity.mjs";
import { assertPythonCorpusRoute } from "./candidate-python-cells.mjs";

/**
 * Join both archived models and relocation traces to the wheel already accepted for this exact candidate.
 *
 * @param exact - Previously qualified positions.
 * @param ledger - Candidate pins.
 * @param read - Compact receipt reader.
 */
export function addPythonIdentityCells(exact,ledger,read)
{
	const name="direct-callable-identity-python",pin=ledger.pythonIdentity,raw=read(name),r=JSON.parse(raw);
	assert.equal(sha256(raw),pin.sha256); assert.equal(r.schemaVersion,1); assert.equal(r.scope,"installed-python-direct-callable-identity");
	const bytes=read("pypi-corpus"),base=JSON.parse(bytes); assert.equal(sha256(bytes),ledger.pythonCorpus.sha256);
	assert.deepEqual([r.candidate,base.candidate,r.source,"sha256:"+r.zip],[ledger.candidate,ledger.candidate,sha256(bytes),ledger.pythonCorpus.digest]);
	const earlier=read("direct-callable-identity"); assert.equal(sha256(earlier),ledger.callableIdentity.sha256);
	assert.equal(r.leanSource,JSON.parse(earlier).leanSource); assert.deepEqual(r.routes.map(row=>row.path),identityRoutes);
	const cells=[];
	for(const [i,row] of r.routes.entries())
	{
		const old=base.results.callables[i]; assertPythonCorpusRoute(old,"callables",base.python);
		assert.deepEqual([row.path,row.archive,row.receipt,r.caller],[old.path,old.archive.sha256,old.receipt,old.facts.caller]);
		assert.deepEqual(row.passes.map(p=>p.pass),["first","second"]);
		for(const p of row.passes) assert.deepEqual([p.model,p.binding,p.contract,p.trace],[
			old.model
			, old.bindingIr
			, directIdentityPositions
			, base.relocations[["callables",p.pass,old.path].join("/")]
		]);
		for(const [shape,{position}] of Object.entries(directIdentityPositions)) cells.push(["python",shape,row.path,position].join("/"));
	}
	assert.ok(cells.every(id=>!exact.has(id)));
	for(const id of cells) exact.set(id,{evidence: name,voComment: pin.voComment});
}
