/** @file Import only a terminal, independent downstream replay of one of the two direct Subtype lanes. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {directSubtypeKeys} from "./lib/candidate-direct-subtype-receipts.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";

const [lane,dest,...extra]=process.argv.slice(2);assert.ok(["native","perl"].includes(lane)&&dest&&!extra.length);
const perl=lane==="perl",id=(perl?"perl-":"")+"direct-subtype",verifier="645a4d36d94acd625a7c802d95b6fe5ea729402f";
const origin=perl?{run: 48389530432,job: 148609182919}:{run: 48389529064,job: 148609178403};
const routes=["ordinary-source","reviewed-ir"];
const expected=routes.flatMap(r=>perl?perlProofConfigs.flatMap(c=>perlProofModes.map(m=>r+" "+c+" "+m+": checked direct scalar after relocation"))
	:[r+": independently authenticated four original packages and reran all four public consumers"]);
const spec={
	verifier
	, tag: "ci/vo1224-"+id+"-replay/"
	, workflow: "candidate-"+id+"-replay.yml"
	, title: perl?"Reinstall direct Subtype component and runtime on four Perl ABIs":"Reopen the four package formats and rerun both direct Subtype routes"
	, steps: perl?["Verify immutable inputs without installing Lean","Verify or build four version and threading combinations","Reopen component and runtime archives and reinstall both ways","Retain the verified CPAN receipt"]
		:["Install downstream tools and verify the immutable inputs","Authenticate each upload and run all public clients on a fresh runner","Retain the verified package and installation receipt"]
	, uploads: {receipt: [id+"-verified-",4]},groups: ["receipt"]
	, /**
	 * Check the producer log sequence and the terminal receipt digest.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const prefix=perl?"Verified independent CPAN direct Subtype receipt ":"Verified direct Subtype receipt ";
		const lines=events.filter(s=>s.startsWith(prefix));assert.equal(lines.length,1);const digest=lines[0].slice(prefix.length);assert.match(digest,/^[a-f0-9]{64}$/u);
		const wanted=[...expected,lines[0]];assert.deepEqual(events.filter(v=>wanted.includes(v)),wanted);
		return {series: {},comparison: digest};
	}
};
const run=fetchCandidateTrialOrigin(spec,origin),a=run.uploads.receipt;
const {raw,keys}=await withBoundedCandidateArchive(a,null,4,async root=>{
	assert.deepEqual(await readdir(root),["receipt.json"]);
	const raw=await readFile(join(root,"receipt.json")),r=JSON.parse(raw);
	assert.equal(sha256(raw),run.comparison);assert.equal(raw.toString(),canonicalJson(r));
	return {raw,keys: directSubtypeKeys(r,lane)};
});
await writeFile(dest,raw,{flag: "wx"});console.log(JSON.stringify({keys,sha256: run.comparison,verification: {...origin,artifact: a.id},zip: a.digest,bytes: a.size_in_bytes,verificationLog: run.log}));
