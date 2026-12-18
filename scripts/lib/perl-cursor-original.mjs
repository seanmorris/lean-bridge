/** @file Authenticate the original complete CPAN synchronous iterator producer and independent replay. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {perlCursorKeys} from "./candidate-perl-immediate-cells.mjs";
import {namedCandidateUploads} from "./candidate-callback-upload-origin.mjs";
import {fetchCandidateTrialOrigin} from "./candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
const hash=v=>sha256(canonicalJson(v));
export const perlCursorAuthority="09b44c8d84c0e2ebf5d20a2082b77881ee3f072b29a6e9045d4433c22ae4c7b6";
export const originalCursorProducer={tag: "perl-immediate",workflow: "candidate-perl-immediate.yml",verifier: "86823e1173bfff7eba13e03d669c57101abaa6e8",run: 48444268342,job: 148803659754,title: "Install Dials cursor callers on four Perl ABIs",execution: "Build both author routes twice and run relocated CPAN cursor callers",setup: ["Check out the verifier","Check out the immutable candidate","Check immutable inputs and install pinned Lean","Restore the four CPAN interpreters at their original absolute prefix","Verify or build four version and threading combinations"]};
export const originalCursorReplay={run: 48446891892,job: 148812771634};
export const originalCursorReplayPin={hosted: {...originalCursorReplay,attempt: 1},log: "cf9d161b8347f8a35213ac4698390c7cf2755e131c109e71f7393303e3d6f421",upload: {id: 16355631128,bytes: 15454,digest: "sha256:adb33b16d276da41c1eb37a809d83fa9bd59ecb8637f8e4dc8fd4fb9d596cf9e"}};
/** Read the exact independently accepted original receipt, not another host's iterator observations. */
export function originalPerlCursor()
{
	const raw=readFileSync(new URL("../../docs/evidence/candidate-226b7fe8/perl-immediate.json",import.meta.url)),r=JSON.parse(raw);assert.equal(sha256(raw),perlCursorAuthority);assert.equal(raw.toString(),canonicalJson(r));assert.deepEqual(perlCursorKeys(r),["ordinary-source","reviewed-ir"].map(route=>"perl/iterator/"+route+"/signature"));return r;
}
export const originalCursorReplaySpec={
	verifier: "82d440edc84fe35a738ae1b6340d56c11238dcf3"
	, workflow: "candidate-perl-immediate-replay.yml"
	, tag: "ci/vo1224-perl-immediate-replay/"
	, title: "Reopen both Dials builds and independently exercise all cursor callers"
	, groups: ["receipt"],uploads: {receipt: ["perl-immediate-verified-",4]}
	, steps: ["Verify immutable inputs without installing Lean"
		, "Verify or build four version and threading combinations"
		, "Reopen component and runtime archives and reinstall both ways"
		, "Retain the verified CPAN receipt"]
	, checkOrder: events=>{
		const r=originalPerlCursor(),expected=r.installs.map(x=>x.loc+" independently reinstalled CPAN cursors "+hash(x));expected.push("Verified independent CPAN cursor receipt "+perlCursorAuthority);assert.deepEqual(events.filter(e=>e.includes(" independently reinstalled CPAN cursors ")||e.startsWith("Verified independent CPAN cursor receipt ")),expected);return {series: {},comparison: perlCursorAuthority};
	}
};
/** Reauthenticate terminal original producer/upload records and the actual independent replay receipt bytes. */
export async function authenticateOriginalPerlCursor()
{
	const reference=originalPerlCursor(),producer=namedCandidateUploads({...originalCursorProducer,requireSuccess: true},["control","first","second"],key=>key==="control"?"Retain authenticated install traces and comparison":"Retain "+key+" clean set of two CPAN handoffs");assert.deepEqual(producer.pins,reference.uploads);assert.equal(sha256(producer.log),reference.log);const replay=fetchCandidateTrialOrigin(originalCursorReplaySpec,originalCursorReplay),a=replay.uploads.receipt;assert.deepEqual({hosted: replay.hosted,log: replay.log,upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest}},originalCursorReplayPin);await withBoundedCandidateArchive(a,null,4,async root=>{
		assert.deepEqual(await nativeArtifactPaths(root),["receipt.json"]);assert.deepEqual(await readFile(join(root,"receipt.json")),Buffer.from(canonicalJson(reference)));
	});return {reference,producer,replay};
}
