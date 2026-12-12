/** @file Require all four installed field programs to use the same checked native binary on each route. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {fieldConsumers,checkManagedFieldRows,managedFieldSites} from "./candidate-managed-fields.mjs";
import {exchangePlacements,exchangeTargets} from "./candidate-exchange-placements.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";

export const managedExchangeProducer="8f5177e2fb8579d68db7fff7d689f44a40ae32f3";
const hash=o=>sha256(canonicalJson(o));
/**
 * Bind each field program to its actual exchange archives and compare the
 * independently executed results before and after moving each installation.
 *
 * @param input - Same-job metadata reconstructed independently from the original release archives.
 * @param callers - Original Ticket-call receipts, including the installed Java/Kotlin classpaths.
 * @param reports - Three toolchain reports for the four field programs.
 * @param programs - Field source texts read from the immutable verifier commit.
 * @param exchangePrograms - Original Ticket callers read from the product, keyed by host.
 */
export function successorManagedFields(input,callers,reports,programs,exchangePrograms)
{
	assert.deepEqual([input.scope,input.candidate,input.verifier],["same-job-managed-exchange",successorNpmProduct,managedExchangeProducer]);
	const donor={packed: input.packed,callers},groups=Object.keys(fieldConsumers).sort(),original=hash(input);
	assert.deepEqual(Object.keys(reports).sort(),groups);assert.deepEqual(Object.keys(callers).sort(),groups);
	const names=Object.values(fieldConsumers).flat().sort();assert.deepEqual(Object.keys(programs).sort(),names);
	const sources=Object.fromEntries(names.map(h=>[h,sha256(programs[h])])),positions=new Set(),outputs=new Set();
	for(const group of groups)
	{
		const r=reports[group];assert.deepEqual([r.schemaVersion,r.candidate,r.verifier,r.group,r.original,r.sources],[1,input.candidate,input.verifier,group,original,sources]);
		checkManagedFieldRows(r,group,donor,sources);
		for(const route of ["ordinary","reviewed"])
		{
			const p=input.packed[route];assert.equal(p.route,route);
			for(const h of fieldConsumers[group])
			{
				const prior=callers[group].facts[route][h],field=r.rows[route].facts[h],pkg=p.packages[exchangeTargets[h]];
				assert.deepEqual([prior.host,prior.route,prior.receipt,prior.archive,pkg.component],[h,route,p.receipt,pkg.archive,p.component]);
				assert.equal(prior.program,sha256(exchangePrograms[h]));assert.deepEqual(prior.positions,exchangePlacements(h,exchangePrograms[h]));
				for(const part of [...prior.positions,...managedFieldSites(h,programs[h])])
				{
					const [shape,site]=part.split("/");positions.add([h,shape,route==="ordinary"?"ordinary-source":"reviewed-ir",site].join("/"));
				}
				for(const output of field.runs)outputs.add(output);
			}
		}
	}
	assert.equal(outputs.size,1,"Field calls disagree across hosts, routes, or relocations");
	return {positions: [...positions].sort(),commonOutput: [...outputs][0],sources};
}
