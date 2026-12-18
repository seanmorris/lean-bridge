/** @file Validate the historical controls for managed signatures. */
import assert from "node:assert/strict";
import test from "node:test";
import {managedControlPins,managedSignaturePrograms,originalManagedControl} from "../scripts/lib/managed-signature-controls.mjs";
import {corpusCandidate} from "../scripts/lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "../scripts/lib/workshop-package-repair.mjs";
for(const suite of Object.keys(managedControlPins))test(suite+" managed clients match the accepted candidate on both product revisions",async()=>{
	const r=await originalManagedControl(suite),direct=suite==="direct-fin",routes=Object.keys(direct?r.routes:r.groups);assert.equal(routes.length,2);
	for(const route of routes)
{
		const old=direct?r.routes[route].originals[0]:r.records[route].first.trial;
		for(const profile of ["java","kotlin","dotnet"])
{
			const obs=old.clients[profile],source=await managedSignaturePrograms(suite,corpusCandidate,profile,obs);
			assert.deepEqual(await managedSignaturePrograms(suite,workshopPackageProduct,profile,obs),source);
			assert.equal(Boolean(source.invalid),suite==="defaults");
			const bad=structuredClone(obs);bad.observations[1].relocated="unchanged but not the recorded outcome";
			await assert.rejects(managedSignaturePrograms(suite,corpusCandidate,profile,bad));
}
}
});
