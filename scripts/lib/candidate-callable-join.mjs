/** @file Join installed callable and compound positions without counting shared witnesses twice. */
import assert from "node:assert/strict";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";

/**
 * Position expectations shared by native installed callers. A caller that
 * ignores its Unit argument must not qualify that callback input.
 *
 * @param unitCompared - Whether the original callback inspects its Unit argument.
 */
export function expectedCallableScopes(unitCompared)
{
	const direct=["parameter","result"], all=[...direct,"callback-parameter","callback-result"];
	return {
		callables: callablePrimitives.map(([,s])=>[s,s==="unit" && !unitCompared ? [...direct,"callback-result"] : all])
		, compounds: ["option","tuple","result","array"].map(s=>[s,s==="array" ? ["field"] : [...direct,"field"]])
		, "structured-callables": ["array","list","option","result","tuple","record","variant","alias"].map(s=>[s,s==="alias" ? direct : all])
	};
}

/**
 * Keep native-oracle witnesses. Validate every overlap before inserting any new row.
 *
 * @param exact - Earlier accepted evidence.
 * @param batch - Independently verified callable and compound positions.
 * @param profile - Host in the new batch.
 * @param prefix - Receipt evidence prefix.
 */
export function mergeNativeCorpusPositions(exact,batch,profile,prefix)
{
	const additions=[];
	for(const [id,obs] of batch)
	{
		assert.ok(id.startsWith(profile+"/") && obs.evidence.startsWith(prefix+"-"));
		if(!exact.has(id)) additions.push([id,obs]);
		else assert.equal(exact.get(id).evidence,"native-oracle-corpus","Unexpected overlap: "+id);
	}
	for(const [id,value] of additions) exact.set(id,value);
	return {previous: batch.size-additions.length,added: additions.length};
}

/**
 * Only concrete host comparisons qualify. In particular, not every caller inspects Unit.
 *
 * @param exact - Already qualified candidate positions.
 * @param r - Authenticated receipt.
 * @param config - Profile, evidence prefix, Unit behavior and host-specific row validator.
 */
export function joinCallableCorpus(exact,r,config)
{
	const {profile,prefix,voComment,unitCompared,validate}=config;
	const direct=["parameter","result"],expected=expectedCallableScopes(unitCompared);
	assert.deepEqual(Object.keys(r.results).sort(),Object.keys(expected)); assert.deepEqual(Object.keys(r.scopes).sort(),Object.keys(expected));
	for(const [fixture,scope] of Object.entries(expected))
	{
		const rows=r.results[fixture]; assert.deepEqual(rows.map(x=>x.path),["ordinary-source","reviewed-ir"]);
		assert.deepEqual(r.scopes[fixture].map(s=>[s.shape,s.positions]),scope);
		assert.equal(r.originals[fixture].first.test,r.originals[fixture].second.test);
		for(const row of rows)
		{
			validate(row,fixture);
			for(const [shape,ps] of scope) for(const p of ps)
			{
				const id=[profile,shape,row.path,p].join("/");
				if(fixture==="structured-callables" && ["option","tuple","result"].includes(shape) && direct.includes(p))
				{ assert.equal(exact.get(id)?.evidence,prefix+"-compounds"); continue; }
				assert.ok(!exact.has(id),id); exact.set(id,{evidence: prefix+"-"+fixture,voComment});
			}
		}
	}
}
