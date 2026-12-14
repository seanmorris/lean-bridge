/** @file Authenticate original Perl host-field build uploads and the independent replay without rebuilding Lean. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {perlPairAuthority} from "./stock-perl-pair.mjs";
import {perlPairFieldKeys} from "./candidate-perl-pair-cells.mjs";
import {perlPairProducer as lane} from "./candidate-perl-pair-replay.mjs";
import {namedCandidateUploads} from "./candidate-callback-upload-origin.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
const hash=v=>sha256(canonicalJson(v));
export const originalPairReplay={run: 48439067326,job: 148785579103};
export const originalPairReplayPin={hosted: {...originalPairReplay,attempt: 1},log: "15b5f38b6698ecc96b87eb26b41c5713cd3ccfc43da189f86b0b9a4dd1c12b48",upload: {id: 16351396537,bytes: 19832,digest: "sha256:c429e7ee4edc4ee1a4264eadc949272438df2f6878ab260c4e1ad963123d1c84"}};
/** Read the exact independently accepted full original host-record comparison; staging or another profile grants no fields. */
export function originalPerlPair()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-pair-fields.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),perlPairAuthority);assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(perlPairFieldKeys(r),["ordinary-source","reviewed-ir"].map(route=>"perl/host-object/"+route+"/field"));return r;
}
export const originalPairReplaySpec={
	verifier: "60cee5a0df79ff5c7f44ba06451c5e912098fe80"
	, workflow: "candidate-perl-pair-replay.yml"
	, tag: "ci/vo1224-perl-pair-replay/"
	, title: "Reopen both Gauge builds and independently reinstall all field callers"
	, groups: ["receipt"],uploads: {receipt: ["perl-pair-verified-",4]}
	, steps: ["Verify immutable inputs without installing Lean"
		, "Verify or build four version and threading combinations"
		, "Reopen component and runtime archives and reinstall both ways"
		, "Retain the verified CPAN receipt"]
	, checkOrder: events=>{
		const reference=originalPerlPair(),expected=reference.installs.map(x=>x.loc+" independently reinstalled and verified "+hash(x));expected.push("Verified independent CPAN Gauge field receipt "+perlPairAuthority);assert.deepEqual(events.filter(e=>e.includes(" independently reinstalled and verified ")||e.startsWith("Verified independent CPAN Gauge field receipt ")),expected);return {series: {},comparison: perlPairAuthority};
	}
};
/** Reauthenticate all original upload events and the actual compact independent replay bytes before retaining new acceptance. */
export async function authenticateOriginalPerlPair()
{
	const reference=originalPerlPair(),producer=namedCandidateUploads({...lane,requireSuccess: true},["control","first","second"],key=>key==="control"?"Retain authenticated install traces and comparison":"Retain "+key+" clean set of three CPAN handoffs");assert.deepEqual(producer.pins,reference.uploads);assert.equal(sha256(producer.log),reference.log);
	const replay=fetchCandidateTrialOrigin(originalPairReplaySpec,originalPairReplay),a=replay.uploads.receipt,pin={hosted: replay.hosted,log: replay.log,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}};assert.deepEqual(pin,originalPairReplayPin);await withBoundedCandidateArchive(a,null,4,async root=>{
		assert.deepEqual(await nativeArtifactPaths(root),["receipt.json"]);assert.deepEqual(await readFile(join(root,"receipt.json")),Buffer.from(canonicalJson(reference)));
	});return {reference,producer,replay};
}
