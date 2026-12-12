/** @file Only the original fixed-product, component-only Workshop producer may supply this evidence. */
import assert from "node:assert/strict";
import {fiveProducers,readFiveOriginal} from "./candidate-five-origin.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const workshopNamedVerifier="9f83403250366761e2a71d0ded2a6e74ae4a2a93";
/**
 * Authenticate the immutable tag, complete first-attempt run, both execution steps and the original ZIP.
 *
 * @param run - Original Actions run.
 * @param job - Selected original job.
 */
export function workshopOriginal(run,job)
{
	assert.ok([run,job].every(s=>/^[1-9]\d*$/u.test(String(s))&&Number.isSafeInteger(Number(s))));
	const suite="npm-workshop-objects",prior=fiveProducers[suite];
	const lane={...prior,run: Number(run),job: Number(job),verifier: workshopNamedVerifier,tag: "unified-"+suite,artifactProduct: workshopPackageProduct,host: "npm",only: suite,maxMiB: 64,requireSuccess: true,title: "Installed successor Workshop objects by npm package name",setup: [...prior.setup,prior.execution],execution: "Run component-only npm installations before and after relocation"};
	const selected=readFiveOriginal(lane,suite),{a,run: hosted,job: worker}=selected;
	assert.deepEqual([worker.runner_group_name,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],["GitHub Actions",hosted.head_branch,hosted.repository.id,hosted.head_repository.id]);
	return selected;
}
