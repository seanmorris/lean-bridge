/** Authenticate the original portable field evidence and stage only the distributions needed by an independent consumer. */
import assert from "node:assert/strict";
import {constants} from "node:fs";
import {cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portablePacketInputs,portablePacketRoutes} from "./lib/candidate-portable-packet-inputs.mjs";
import {packetArtifacts,packetControl,packetProducerSpec} from "./lib/candidate-portable-packet-replay.mjs";
import {portablePacketKeys} from "./lib/candidate-portable-packet-cells.mjs";
const [checkout,suite,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&destination&&!rest.length&&["aliases","variants"].includes(suite));
const old=await readFile(new URL("../docs/evidence/candidate-226b7fe8/portable-packet-fields.json",import.meta.url));
assert.equal(sha256(old),"3800e7b5b264d3eacb127147b8523dadf1ae37fa2026650ed499d2c83e3f7fee");const r=JSON.parse(old);assert.equal(portablePacketKeys(r).length,18);
const spec=packetProducerSpec(r.verifier),{run,job}=r.hosted,origin=fetchCandidateTrialOrigin(spec,{run,job});assert.equal(origin.log,r.log);
const out=resolve(destination),inputs=await portablePacketInputs(await realpath(checkout),suite),original=r.suites[suite];
const inspect=(key,fn)=>{const a=origin.uploads[key];assert.deepEqual(r.hosted.uploads[key],{upload:a.id,bytes:a.size_in_bytes,digest:a.digest});return withBoundedCandidateArchive(a,null,spec.uploads[key][1],fn);};
const state=await inspect(suite+"-control",p=>packetControl(p,suite,inputs,r.verifier));assert.deepEqual(state.groups,original.groups);
assert.equal(original.comparison,origin.comparison[suite]);await mkdir(out);
for(const route of portablePacketRoutes){
	const key=suite+"-first-"+route,dir=join(out,route);
	await inspect(key,async root=>{
		const {trial,packages,proof}=await packetArtifacts(root,suite,route,"first",state,inputs);
		assert.deepEqual({trial,packages},original.records[route].first);assert.equal(proof.semantic,origin.builds[suite][route][0]);
		const evidence=state.staged[route],vendor=evidence.vendor;await mkdir(dir);
		await cp(root,join(dir,"handoff"),{recursive:true,errorOnExist:true,force:false,mode:constants.COPYFILE_FICLONE});
		const {result}=await readVerifiedPackageSetReceipt({receiptPath:join(dir,"handoff/package-set-receipt.json")});assert.equal(result.receiptSha256,trial.release.receipt);
		await mkdir(join(dir,"vendor"));assert.equal(vendor.archive,"rust-dependencies.tar.gz");assert.equal(sha256(evidence.registry),vendor.sha256);
		await writeFile(join(dir,"vendor",vendor.archive),evidence.registry,{flag:"wx"});await writeFile(join(dir,"vendor/dependencies.json"),canonicalJson(vendor),{flag:"wx"});
		if(evidence.dependency)await inspect(suite+"-control",async p=>{
			const a=evidence.dependency;assert.equal(a.archive,"typing_extensions-4.16.0-py3-none-any.whl");
			const b=await readFile(join(p,route,a.archive));assert.equal(sha256(b),a.sha256);await writeFile(join(dir,a.archive),b,{flag:"wx"});
		});
		await writeFile(join(dir,"origin.json"),canonicalJson({product:r.candidate,suite,route,run,job,log:r.log,upload:r.hosted.uploads[key],release:trial.release}),{flag:"wx"});
		console.log("Authenticated original",suite,route,"archive",r.hosted.uploads[key].upload);
	});
}
