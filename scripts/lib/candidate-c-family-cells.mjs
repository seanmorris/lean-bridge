/** @file Admit individually pinned C/C++ suites; preserve oracle and compound witnesses for overlapping cells. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { cFamilyOrigin } from "./candidate-c-family-origin.mjs";
import { cRoutes,nativeCorpusSuites } from "./candidate-c-family-corpus.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { directIdentityPositions } from "./candidate-callable-identity.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

const digest=s=>assert.match(s,/^[0-9a-f]{64}$/u);
const suites=["native-compounds","c-callables","cpp-callables","c-structured-callables","cpp-structured-callables"];

/**
 * Read only explicitly accepted receipts. Validate the whole batch before
 * changing the map; neither a successful sibling nor a queued run is a pin.
 *
 * @param exact - Current qualified cells, including the native oracle.
 * @param ledger - Candidate ledger, optionally pinning a subset of the five suites.
 * @param read - Compact evidence reader.
 */
export function addCFamilyCells(exact,ledger,read)
{
	const pins=ledger.cFamilyCorpus??{},batch=new Map(),expected=expectedCallableScopes(false),uploads=new Set();
	assert.ok(Object.keys(pins).every(s=>suites.includes(s)));
	for(const suite of suites.filter(s=>Object.hasOwn(pins,s)))
	{
		const key="c-family-"+suite,pin=pins[suite],raw=read(key),r=JSON.parse(raw),h=r.hosted;
		assert.equal(sha256(raw),pin.sha256); assert.equal(ledger.candidate,corpusCandidate);
		assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.suite,r.scope],[1,ledger.candidate,cFamilyOrigin.verifier,suite,"installed-native-corpus-archive"]);
		assert.deepEqual([h.run,h.job,h.attempt,h.upload,h.digest],[cFamilyOrigin.run,cFamilyOrigin.job,1,pin.upload,pin.digest]);
		assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u); assert.ok(Number.isSafeInteger(h.upload) && h.upload>0 && !uploads.has(h.upload)); uploads.add(h.upload);
		assert.ok(["success","failure"].includes(h.conclusion)); assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
		for(const hash of [r.log,r.test,r.comparison]) digest(hash);
		const [target,fixture]=nativeCorpusSuites[suite],hosts=target==="native" ? ["c","cpp"] : [target];
		const ids=cRoutes.flatMap(route=>hosts.map(host=>host+"/"+route));
		assert.deepEqual(r.rows.map(row=>row.profile+"/"+row.path),ids);
		assert.deepEqual(Object.keys(r.sources).sort(),hosts); assert.deepEqual(Object.keys(r.scopes).sort(),hosts);
		assert.deepEqual(Object.keys(r.identity).sort(),fixture==="callables" ? [...ids].sort() : []);
		for(const host of hosts) assert.deepEqual(r.scopes[host].map(s=>[s.shape,s.positions]),expected[fixture]);
		assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
		for(const pass of Object.values(r.originals))
		{
			digest(pass.report); digest(pass.tap); assert.deepEqual(Object.keys(pass.relocations).sort(),[...ids].sort());
			for(const hash of Object.values(pass.relocations)) digest(hash);
		}
		assert.equal(new Set(r.rows.map(row=>row.archive.sha256)).size,r.rows.length);
		for(const row of r.rows)
		{
			const {profile,path}=row,id=profile+"/"+path;
			for(const hash of [row.caller,row.model,row.runtime,row.archive.sha256,row.receipt,row.binding]) digest(hash);
			assert.equal(r.sources[profile],row.caller);
			const positions=[...expected[fixture]];
			if(fixture==="callables")
			{
				assert.deepEqual(r.identity[id],directIdentityPositions);
				for(const [shape,{position}] of Object.entries(directIdentityPositions)) positions.push([shape,[position]]);
			}
			for(const [shape,ps] of positions) for(const p of ps)
			{
				const cell=[profile,shape,path,p].join("/"),prior=exact.get(cell)??batch.get(cell);
				if(!prior) batch.set(cell,{evidence: key,voComment: pin.voComment});
				else if(prior.evidence!=="native-oracle-corpus")
					assert.ok(fixture==="structured-callables" && prior.evidence==="c-family-native-compounds" && ["tuple","option","result"].includes(shape) && ["parameter","result"].includes(p),"Unexpected overlap: "+cell);
			}
		}
	}
	for(const [cell,claim] of batch) exact.set(cell,claim);
	return batch.size;
}
