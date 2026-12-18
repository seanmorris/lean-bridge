/** @file Bind installed cursor signatures to the independent replay of the unified PHP-Wasm release. */
import assert from "node:assert/strict";
import {pullsProduct} from "./candidate-zend-pulls-project.mjs";
import {pullsInstallVerdict} from "./candidate-pulls-install-verdict.mjs";
import {pullsTrace} from "./candidate-zend-pulls-check.mjs";

export const pullsOrigin={run: 48885917102,job: 150339556216,verifier: "192d526332af79c73b0728b6d54139b0d37ac057"};

/**
 * Only two iterator signatures qualify, even though each is exercised in sixteen host configurations per build.
 *
 * @param r - Verified hosted upload and independent installed rerun.
 */
export function verifiedPullsSignatures(r)
{
	const h=r.provenance;
	assert.deepEqual([r.product,r.pins.revision,r.verifier,h.run,h.job,h.attempt],[pullsProduct,pullsProduct,pullsOrigin.verifier,pullsOrigin.run,pullsOrigin.job,1]);
	assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);assert.ok(Number.isSafeInteger(h.upload)&&h.upload>0);
	for(const pin of [r.hostedReceipt,r.replayReceipt])assert.match(pin,/^[a-f0-9]{64}$/u);
	assert.deepEqual(r.trace,pullsTrace);const v=pullsInstallVerdict(r.reports,r.pins);
	assert.deepEqual([v.status,v.changed,v.installedRuns],["passed-local-check",{},64]);
	const ids=["php-wasm/iterator/ordinary-source/signature","php-wasm/iterator/reviewed-ir/signature"];
	assert.deepEqual(r.signatures,ids);return ids;
}
