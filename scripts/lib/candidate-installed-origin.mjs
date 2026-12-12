/** @file Bind one installed suite to its host-specific checkout, verifier and original terminal job. */
import assert from "node:assert/strict";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

export const phpOrigin={verifier: "85b12e9d9a68070ddf6fa33b10035d242ac7fd01",run: 48046144023,job: 147407711247};
export const witOrigin={verifier: "31bb6605c2f8e20db4951368bc2340dd3603b5cf",run: 48047995329,job: 147414039821};
export const installedSuiteLanes={
	perl: {host: "perl",only: "perl-callables",tag: "perl-callables",verifier: "8523e42d9649c9a756928b61635733992648cf54",run: 48055812970,job: 147440900603,workflow: "candidate-native-delivery.yml",title: "Installed CPAN primitive callbacks across four ABIs and two install modes",setup: ["Check out the immutable PR candidate separately","Install the pinned producer toolchain","Verify or build the four Perl toolchains"],execution: "Build twice and replay with downstream tools only",uploadStep: "Retain original archives and installed caller evidence",maxMiB: 280}
	, phpWasm: {host: "php-wasm",scope: "installed-php-wasm-corpus",verifier: "370f3a8608cc9f0ba04bb8b690061bc0b5815204",run: 48052404255,job: 147429202981,workflow: "candidate-php-wasm-corpus.yml",title: "Installed wasm32 PHP in Node and Chromium",setup: ["Check out the immutable candidate","Check out the exact Lean runtime sources","Install the pinned PHP-Wasm SDK and both downstream hosts","Build the pinned shared wasm32 runtime"],execution: "Run the original PHP-Wasm callers twice",maxMiB: 180}
	, php: {host: "php",...phpOrigin,workflow: "candidate-php-corpus.yml",title: "Installed native PHP callbacks and compound values",setup: ["Check out the immutable candidate","Install pinned Lean and downstream PHP tools"],execution: "Build and execute the three original PHP suites twice",maxMiB: 180}
	, wit: {host: "wit",...witOrigin,workflow: "candidate-component-oracle.yml",title: "Installed Wasmtime callbacks and compound values",setup: ["Check out the immutable PR candidate separately","Install Lean, Composer and the pinned Wasmtime tools"],execution: "Run the original native WIT consumers twice",maxMiB: 200}
};

const witStructuredRetry={
	...installedSuiteLanes.wit
	, verifier: "fa959bd9d9dc2acb34efa39d0ad713fd5514d77d"
	, run: 48050198292
	, job: 147421685567
	, tag: "wit-structured"
	, only: "wit-structured-callables"
	, skippedUploads: ["wit-callables","wit-compounds"]
};
export const phpWasmFieldOrigin={
	...installedSuiteLanes.phpWasm
	, verifier: "13b76c3d7f9adcc02874e7e4159e305b7ff8144d"
	, run: 48082857861
	, job: 147535288554
	, tag: "php-wasm-fields"
	, title: "Installed wasm32 PHP record fields"
	, only: "php-wasm-collections"
	, scope: "installed-php-wasm-record-fields",requireSuccess: true
	, skippedUploads: ["php-wasm-callables","php-wasm-compounds","php-wasm-structured-callables"]
	, verifierInputs: ["docs/php.md","tests/helpers/php-wasm-collection-fixture.mjs","tests/fixtures/collection-consumers/php-wasm.php","tests/helpers/collection-fixture.mjs"]
};

/**
 * Bind a single first-attempt Perl field run to its exact tag, producer and terminal job.
 *
 * @param run - Selected original run ID; not sufficient on its own to qualify an archive.
 * @param job - Selected original job ID.
 */
export function perlFieldOrigin(run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n) && n>0));
	return {...installedSuiteLanes.perl
		, only: "perl-collections"
		, tag: "perl-collections"
		, scope: "installed-four-abi-perl-record-fields"
		, requireSuccess: true
		, verifier: "110922a99be8a124818b70c1ba61e5a18df1657b"
		, title: "Installed CPAN record fields across four ABIs and two install modes"
		, run
		, job};
}

/**
 * Select the immutable four-ABI structured callback producer, never the fields or primitive run.
 *
 * @param run - Original first-attempt run.
 * @param job - Single hosted producer.
 */
export function perlStructuredOrigin(run,job)
{
	assert.ok([run,job].every(n=>Number.isSafeInteger(n) && n>0));
	return {
		...installedSuiteLanes.perl
		, only: "perl-structured-callables"
		, tag: "perl-structured-callables"
		, scope: "installed-four-abi-perl-structured-callbacks"
		, requireSuccess: true
		, verifier: "ee9a6c39aa81680853236c37fd47da0f0bbe63c7"
		, title: "Installed CPAN structured callbacks across four ABIs and two install modes"
		, run
		, job
	};
}

/**
 * Only the incomplete structured suite moves to a second producer; the two
 * completed selections keep their immutable first-job identities.
 *
 * @param suite - Name of the installed WIT selection.
 */
export function witSuiteLane(suite)
{
	assert.ok(["wit-callables","wit-compounds","wit-structured-callables"].includes(suite));
	return suite===witStructuredRetry.only ? witStructuredRetry : installedSuiteLanes.wit;
}

/**
 * Established lanes name both candidate and verifier; newer pinned producers may name the verifier alone.
 *
 * @param lane - Pinned producer identity, never supplied by the uploaded archive.
 * @param suite - Expected suite or package-set selection.
 */
export const installedArtifactName=(lane,suite)=>(lane.artifactPrefix??"candidate-")+suite+"-"+(lane.verifierNamedUpload===true?"":(lane.artifactProduct??corpusCandidate)+"-")+lane.verifier;

/**
 * A sibling's successful comparison is not evidence for this suite.
 *
 * @param lane - Explicitly pinned host workflow and original job identity.
 * @param suite - Selected callback or compound suite.
 * @param run - Actions run.
 * @param job - Original job.
 * @param a - Current original artifact metadata.
 */
export function checkInstalledSuiteOrigin(lane,suite,run,job,a)
{
	assert.ok(lane.only===suite || ["callables","compounds","structured-callables"].some(s=>suite===lane.host+"-"+s)); const {verifier}=lane,repo="seanmorris/lean-bridge";
	if(lane.only) assert.equal(suite,lane.only);
	assert.deepEqual([run.id,job.id,run.head_sha,job.head_sha],[lane.run,lane.job,verifier,verifier]);
	assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
	assert.deepEqual([run.path,run.event,run.head_branch],[".github/workflows/"+lane.workflow,"create","ci/vo1224-"+(lane.tag??lane.host+"-corpus")+"/"+verifier]);
	assert.deepEqual([job.run_id,run.run_attempt,job.run_attempt,job.name],[run.id,1,1,lane.title]);
	assert.ok(job.labels.includes("ubuntu-24.04")); assert.deepEqual([run.status,job.status],["completed","completed"]);
	assert.ok(["success","failure"].includes(run.conclusion)); assert.equal(job.conclusion,run.conclusion);
	if(lane.requireSuccess) assert.equal(job.conclusion,"success");
	const step=name=>job.steps.filter(s=>s.name===name).map(s=>s.conclusion);
	for(const name of [...lane.setup,lane.uploadStep??"Retain "+suite+" originals"]) assert.deepEqual(step(name),["success"]);
	for(const other of lane.skippedUploads??[]) assert.deepEqual(step("Retain "+other+" originals"),["skipped"]);
	assert.deepEqual(step(lane.execution),[lane.independentSuite===true?"success":run.conclusion]);
	assert.equal(a.name,installedArtifactName(lane,suite));
	assert.deepEqual([a.workflow_run.id,a.workflow_run.head_sha,a.expired],[run.id,verifier,false]); assert.match(a.digest,/^sha256:[0-9a-f]{64}$/u);
	assert.ok(Number.isSafeInteger(a.id) && a.id>0 && Number.isSafeInteger(a.size_in_bytes) && a.size_in_bytes>0 && a.size_in_bytes<=lane.maxMiB*1024**2);
	assert.ok(Date.parse(job.started_at)<=Date.parse(a.created_at) && Date.parse(a.created_at)<=Date.parse(job.completed_at));
}
