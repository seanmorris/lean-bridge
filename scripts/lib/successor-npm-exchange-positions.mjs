/** @file Reconcile original and public-name observations before adding an npm exchange position. */
import assert from "node:assert/strict";
import {fiveIdentityPositions} from "./candidate-five-identity-cells.mjs";
import {successorNpmProduct} from "./candidate-npm-corpus.mjs";
import {ticketSuites} from "./candidate-ticket.mjs";
import {checkExchangeNpmClient} from "./successor-npm-exchange-clients.mjs";
import {exchangeNpmProducer,exchangeNpmSuites} from "./successor-npm-exchange-origin.mjs";

const plainEntry="585f111e1c12e6f1c3b351d14e47ca7b9b198788921fac9637634f7261d0ded4";
export const npmExchangePins={
	ticket: ["bbff69c4d9434328f0af824306fa2e68cec2a9fad3a88190fc9d0a5d3f7f72cf",16604588756,7927181,"sha256:5706d25c7a29d7789209964c9639eb6e0abc72fb13bbeff982c6d932964e3007"]
	, tariff: ["41128c0e74211ee2c4563c5de337cb3118ee63884029462704e3c36057a20256",16605191956,7083656,"sha256:0acc2c1f7db56788c58ba7485c7fa4859eec4b63a1f934a45218ee23900bc21a"]
	, "application-callbacks": ["d024cfa693c2659912f36d86d1815073d4f8ce9a32a06d40f3ee92e2ee321026",16604654945,7109288,"sha256:a51af13bc5e41e34a8c4816ec0e22d9696df42b7ee9a8636be95aaa0a0b03f18"]
};
/**
 * The container receipt must already be authenticated by its exact digest. Derive coverage from
 * the programs on the two author routes, their resolved packages, and their relocated observations.
 *
 * @param suite - Selected hosted suite.
 * @param r - Independently replayed original release and client transcripts.
 */
export function namedExchangePositions(suite,r)
{
	assert.ok(exchangeNpmSuites.includes(suite));const b=r.named;
	const [,upload,bytes,digest]=npmExchangePins[suite];
	assert.deepEqual(r.hosted,{run: 48944508993,job: 150537061565,attempt: 1,conclusion: "success",suiteConclusion: "success",upload,bytes,digest});
	assert.deepEqual([r.scope,r.suite,r.candidate,r.verifier,r.schemaVersion],["successor-installed-by-name-npm-"+suite,suite,successorNpmProduct,exchangeNpmProducer,1]);
	assert.deepEqual([b.scope,b.suite,b.product,b.verifier,b.comparison],["successor-by-name-npm-exchange",suite,r.candidate,r.verifier,r.comparison]);
	return exchangeObservedPositions(suite,r);
}
/**
 * Derive verified positions from installed callers after the caller authenticates the release and job.
 *
 * @param suite - Named package suite.
 * @param r - Its authenticated build and consumer record.
 */
export function exchangeObservedPositions(suite,r)
{
	assert.ok(exchangeNpmSuites.includes(suite));const ticket=suite==="ticket",names=ticket?ticketSuites:[suite];
	const pkg=ticket?"owned-aggregates":"@example/tariff-quotes",b=r.named,rt="@lean-bridge/runtime";
	assert.deepEqual(Object.keys(b.rows).sort(),["ordinary","reviewed"]);
	for(const f of r.rows)
	{
		const row=b.rows[f.route];assert.deepEqual(Object.keys(row).sort(),[...names].sort());
		for(const name of names)
		{
			const v=row[name],old=ticket?f.consumers[name]:f;
			const report={installedBytes: [f.core,f.main].sort(),sourceHashes: ticket?r.sources[name]:r.sources};
			const {framework,resolved}=v.browsers.react;
			assert.deepEqual(framework.map(e=>e.name),["react","react-dom","scheduler"]);
			for(const e of framework)assert.deepEqual([e.sha256,e.version],[resolved.packages[e.name].archive,resolved.packages[e.name].version]);
			assert.ok(!Object.hasOwn(resolved.direct,rt));
			checkExchangeNpmClient(v,{facts: f,node: old.replay,react: {framework,resolved},pkg,report,engines: old.engines,plainEntry});
		}
	}
	const keys=fiveIdentityPositions(r,"npm-"+suite);assert.deepEqual(keys,r.positions);return keys;
}
