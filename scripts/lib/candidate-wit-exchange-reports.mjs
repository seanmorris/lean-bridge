/** @file Compare independently built WIT releases against exact downstream identity observations. */
import assert from "node:assert/strict";
import {workshopProduct} from "./wit-object-product.mjs";

/**
 * Build identities may differ across compilers, but not between repeats on one host.
 * Source, reviewed input, guest binaries, observations and loader behavior are portable here.
 *
 * @param first - First author report.
 * @param second - Second author report.
 * @param client - First installed consumer.
 * @param repeat - Independently installed second consumer.
 * @param baseline - Reviewed source and caller controls from the local builds.
 * @param mode - Set to --successor only for a separate, product-pinned successor run.
 */
export function checkExchangeReports(first,second,client,repeat,baseline,mode)
{
	const product=workshopProduct(mode);
	assert.deepEqual(first,second);assert.deepEqual(client,repeat);
	const profile="native-wit-object-task-v1",routes=["ordinary","reviewed"];
	assert.deepEqual([first.candidate,client.candidate,first.profile,client.profile],[product,product,profile,profile]);
	assert.deepEqual(first.historical,baseline.author.historical);
	assert.deepEqual(Object.keys(first.rows).sort(),routes);
	assert.deepEqual(Object.keys(client.packages).sort(),routes);
	assert.deepEqual(client.positions,["parameter","result","callback-parameter","callback-result"]);
	assert.equal(client.client,baseline.installed.client);assert.deepEqual(client.guests,baseline.installed.guests);
	assert.equal(client.provider,baseline.installed.provider);
	const expected=[0,2147483648,4294967293].flatMap(level=>[
		{level,provider: "echo",result: 101}
		, {level,provider: "swap",result: 202}
	]);
	assert.deepEqual(client.cases,{ordinary: expected,reviewed: expected});
	assert.notEqual(first.rows.ordinary.archive,first.rows.reviewed.archive);
	assert.notEqual(first.rows.ordinary.receipt,first.rows.reviewed.receipt);
	for(const route of routes)
	{
		const row=first.rows[route],p=client.packages[route];
		assert.match(row.archive,/^[a-f0-9]{64}$/u);assert.match(row.receipt,/^[a-f0-9]{64}$/u);
		assert.equal(row.tree,baseline.author.rows[route].tree);
		assert.deepEqual([p.archive,p.receipt,p.publicIr,p.reviewed,p.runner,p.runpath],
			[row.archive,row.receipt,first.historical.review,route==="reviewed"?first.historical.review:null,"bin/workshop-run","$ORIGIN/../lib"]);
		// A new release may add files. Its complete file inventory is checked against its own archive.
		if(mode)assert.ok(Number.isSafeInteger(p.verifiedMembers)&&p.verifiedMembers>0);
		else assert.equal(p.verifiedMembers,baseline.installed.packages[route].verifiedMembers);
	}
}
