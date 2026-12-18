/** @file Accept only the two exact builds and their original uploads from the selected Envelope.tree job. */
import assert from "node:assert/strict";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
const routes=["ordinary-source","reviewed-ir"];
export const repairedEnvelopeOrigin={run: 49092805573,job: 151012941334,verifier: "c24dee33dc6bc1c0d0577609fdb6c2c83fbadf85"};
/**
 * Identify the hosted envelope run and verifier.
 *
 * @param product - Immutable product revision under test.
 * @param verifier - Revision of the independent verifier.
 * @param ids - Hosted run and job identifiers.
 */
export function envelopeStockOrigin(product,verifier,ids)
{
	const repair=product===workshopPackageProduct;
	if(repair)assert.deepEqual({...ids,verifier},repairedEnvelopeOrigin);else assert.equal(product,corpusCandidate);
	const steps=[
		"Check out verifier and independent callers"
		, "Check out the immutable producer without historical evidence"
		, "Verify inputs before installing downstream tools"

		, "Install isolated SDK and record tool paths"
		, "Run both clean producers and their source-free consumers"
		, "Retain ordinary-source packages and observations"
		, "Retain reviewed-IR packages and observations"];
	return fetchCandidateTrialOrigin({
		verifier
		, workflow: "candidate-recursive-envelope.yml"
		, tag: repair?"ci/vo1224-repaired-recursive-envelope/":"ci/vo1224-recursive-envelope/"
		, groups: routes
		, title: "Install and relocate recursive Envelope.tree NuGet and Composer packages"
		, start: "clean NuGet and Composer build and installed recursive Envelope.tree callers"
		, finish: "Verified NuGet and Composer recursive Envelope.tree routes: "
		, steps
		, uploads: Object.fromEntries(routes.map(r=>[r,["recursive-envelope-"+r+"-"+product+"-",300]]))},ids);
}
/**
 * Derive the retained identity of the stock envelope producer.
 *
 * @param origin - Verified producer and upload identities.
 */
export function envelopeStockPin(origin)
{
	const {builds,comparison,log,hosted,uploads}=origin;
	return {builds,comparison,log,hosted,uploads: Object.fromEntries(routes.map(r=>{const a=uploads[r];return [r,{id: a.id,bytes: a.size_in_bytes,digest: a.digest}];}))};
}
