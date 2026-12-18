/** @file Pin each record upload to its own completed job, archive, toolchain and immutable candidate. */
import assert from "node:assert/strict";
import { corpusCandidate,successorNpmProduct } from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const original={prefix: "ci/vo1224-installed-fields/",verifier: "b33219c98881195c393125cf405a507b60bdbabe",run: 48075604906,jobs: {rust: 147509633678,dotnet: 147509634096,ruby: 147509635318}};
const python={prefix: "ci/vo1224-installed-python-fields/",verifier: "79d9464746b02baab8f75393329996880d95c050",run: 48077780555,jobs: {python: 147517255986}};
export const componentFieldHosts={"php-native": "php-collections","wit-wasi": "wit-collections"};
const component={prefix: "ci/vo1224-component-fields/",verifier: "9183fedd8fae591272974d8ae2c47db94403724c",run: 48080552279,jobs: {"php-native": 147527114895,"wit-wasi": 147527115289}};
const setup={dotnet: ["Select the pinned .NET 8 SDK"],rust: ["Install pinned Rust 1.90.0"],ruby: ["Select MRI Ruby 3.3.12"],python: ["Select CPython 3.11.18","Select CPython 3.12.16","Prepare the isolated Python type checker","Stage and verify the two offline Python backport wheels"]};
/**
 * Resolve a profile to its exact authorized run; a failed sibling's upload never qualifies.
 *
 * @param host - Installed package profile.
 */
export function installedFieldLane(host)
{
	const lane=Object.hasOwn(componentFieldHosts,host) ? component : host==="python" ? python : original;assert.ok(Object.hasOwn(lane.jobs,host));return lane;
}
/**
 * Select the successor's single-host run, never an original multi-host run or another collection tag.
 *
 * @param host - One of the four independently scheduled package formats.
 * @param run - Terminal first attempt.
 * @param job - Sole matrix job.
 * @param [repair] - Select the repaired release's separately scheduled producer.
 */
export function successorInstalledFieldLane(host,run,job,repair=false)
{
	assert.ok(Object.hasOwn(setup,host)&&[run,job].every(n=>Number.isSafeInteger(n)&&n>0));
	const setupSteps=["Check out the verifier","Check out the immutable candidate","Install pinned Lean and native tooling",...setup[host]];
	return {
		artifactProduct: repair?workshopPackageProduct:successorNpmProduct
		, verifier: repair?"281b273167582c036d36a914f88c4e79396d4f71":"785294c71335efdd82e2f406c0b0085995d6a287"
		, workflow: "candidate-installed-fields.yml"
		, tag: (repair?"repaired-collections-":"unified-collections-")+host
		, host
		, only: host+"-collections"
		, run
		, job
		, maxMiB: 256
		, requireSuccess: true
		, title: "Installed "+host+" record fields"
		, setup: setupSteps
		, execution: "Build twice and run installed record callers"
		, uploadStep: "Retain installed record archives and observations"
	};
}
/**
 * A green job may be replayed as soon as its artifact and terminal logs are available.
 * Other matrix jobs have no authority over its outcome.
 *
 * @param host - Profile whose archive is being inspected.
 * @param run - Original workflow run.
 * @param job - Selected matrix job.
 * @param a - Original upload metadata.
 */
export function checkInstalledFieldsOrigin(host,run,job,a)
{
	const lane=installedFieldLane(host),repo="seanmorris/lean-bridge",v=lane.verifier,isComponent=lane===component;
	assert.deepEqual([run.id,job.run_id,a.workflow_run.id,job.id],[lane.run,lane.run,lane.run,lane.jobs[host]]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name,run.event,run.path],[repo,repo,"create",isComponent ? ".github/workflows/candidate-component-fields.yml" : ".github/workflows/candidate-installed-fields.yml"]);
	assert.deepEqual([run.head_branch,run.head_sha,job.head_sha,a.workflow_run.head_sha],[lane.prefix+v,v,v,v]);
	assert.deepEqual([run.run_attempt,job.run_attempt,job.name,job.status,job.conclusion],[1,1,"Installed "+host+" record fields","completed","success"]);
	assert.ok(job.labels.includes("ubuntu-24.04"));assert.ok(run.status==="in_progress" || (run.status==="completed" && ["success","failure"].includes(run.conclusion)));
	const steps=isComponent ? ["Install pinned Lean and native tools",host==="php-native" ? "Install downstream PHP and Composer" : "Install pinned Wasmtime and wasm-tools","Build twice and run the installed collection caller","Retain the original archives and installed reports"] : ["Install pinned Lean and native tooling",...setup[host],"Build twice and run installed record callers","Retain installed record archives and observations"];
	for(const name of ["Check out the verifier","Check out the immutable candidate",...steps])
		assert.deepEqual(job.steps.filter(s=>s.name===name).map(s=>[s.status,s.conclusion]),[["completed","success"]],name);
	assert.equal(a.name,"candidate-"+(componentFieldHosts[host]??host+"-collections")+"-"+corpusCandidate+"-"+v);assert.equal(a.expired,false);assert.match(a.digest,/^sha256:[a-f0-9]{64}$/u);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=256*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}
