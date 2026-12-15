/** @file Derive Python worker coverage from both CPython builds and all eight component-only installs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {repairedPythonWorkerProducer} from "./repaired-python-worker-origin.mjs";
import {checkPythonWorkerBuilds} from "./repaired-python-worker-builds.mjs";
import {checkNamedPythonWorkers} from "./candidate-python-worker-client.mjs";
import {pythonWorkerPositions,reconcilePythonWorkerTrials} from "./candidate-python-worker-cells.mjs";
/**
 * Verify a repaired receipt; historical controls and component wheels on a single ABI are insufficient.
 *
 * @param r - Installation evidence for the selected release.
 */
export async function repairedPythonWorkerPositions(r)
{
	const {candidate,verifier,inputs,interpreters,captures,hosted}=r;
	assert.deepEqual([r.scope,r.schemaVersion,candidate,verifier,hosted.attempt],["reinstalled-repaired-python-workers",1,workshopPackageProduct,repairedPythonWorkerProducer,1]);
	assert.ok([hosted.run,hosted.job,hosted.artifact,hosted.bytes].every(n=>Number.isSafeInteger(n)&&n>0)&&hosted.bytes<=144*2**20);
	assert.match(hosted.zip,/^sha256:[a-f0-9]{64}$/u);assert.match(r.log,/^[a-f0-9]{64}$/u);
	assert.deepEqual(hosted,{run: 49028006056,job: 150805033951,attempt: 1,artifact: 16639389311,bytes: 51692509,zip: "sha256:9b93ef1c720e45f4cee8e0f07309e7933c5dca6aa9be0a846fc40f0b823ec238"});
	assert.equal(r.log,"665ef998d3b0a0af09d9d12b90e0b97b7b57f2f61ff8fa5e431f0159229b307d");
	const bytes=await readFile(new URL("../../docs/evidence/candidate-226b7fe8/python-workers.json",import.meta.url));
	assert.equal(sha256(bytes),"f7aab1f68fc2865f370898d1c74e064b036226a09c0f8538227069b73714e9f2");const old=JSON.parse(bytes);
	assert.equal(r.client,old.client);assert.deepEqual(inputs,old.inputs);
	const {floors,wheels}=reconcilePythonWorkerTrials(r);
	checkPythonWorkerBuilds(captures.map(c=>({...c,releases: r.evidence[c.floor].trial.releases})));
	for(const floor of ["311","312"])
	{
		const {trial,independent}=r.evidence[floor],control=old.evidence[floor];
		for(const role of ["ordinary","reviewed","peer"])
		{
			const a=trial.releases[role],b=control.trial.releases[role];
			for(const k of ["source","binding","tag","sites"])assert.deepEqual(a[k],b[k]);
		}
		for(const role of ["ordinary","reviewed"])
		{
			checkNamedPythonWorkers(independent[role].applications);
			const patch=independent[role].report.python[2];assert.ok(Number.isSafeInteger(patch)&&patch>=0);
			assert.deepEqual(trial.clients[role].applications,independent[role].applications);
		}
	}
	assert.notEqual(r.evidence["311"].interpreter,r.evidence["312"].interpreter);
	assert.notEqual(interpreters["311"].binary,interpreters["312"].binary);
	const comparison={schemaVersion: 1,scope: "repaired-installed-python-worker-wheels",candidate,verifier,inputs,floors,interpreters,clientSha256: r.client,wheels,captures};
	assert.equal(sha256(canonicalJson(comparison)),r.comparison);return pythonWorkerPositions();
}
