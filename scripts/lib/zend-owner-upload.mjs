/** Bind stock reinstalls and independent API replay to the same immutable hosted upload. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {zendOwnerOrigin} from "./repaired-zend-owner-builds.mjs";
import {singleSuccessorUpload} from "./successor-one-upload.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const verifier="08a2fadff0709e5e6de3aebafe851b0f0d9fd667";
export function zendOwnerUpload(repair,run,job){
	if(!repair){
		const o=zendOwnerOrigin,a={id:o.upload,size_in_bytes:o.bytes,digest:"sha256:"+o.archive};
		return {a,h:{run:o.run,job:o.job,attempt:1,verifier:o.candidate,upload:a.id,bytes:a.size_in_bytes,digest:a.digest}};
	}
	assert.deepEqual([run,job],["49087286973","150995630929"],"Expected the pinned repaired ownership run and job");
	const lane={run:Number(run),job:Number(job),verifier,tag:"repaired-zend-owners",only:"repaired-zend-owners",artifactPrefix:"",artifactProduct:workshopPackageProduct,
		workflow:"candidate-zend-envelope.yml",title:"Installed PHP-Wasm ownership across two packages in Node and Chromium",
		setup:["Check out verifier","Check out the immutable candidate","Check the immutable checkout and verify the installer","Install the locked PHP-Wasm SDK and Chromium","Restore the authenticated shared runtime if its upload is available"],
		execution:"Build primary and peer packages twice and exercise installed ownership",uploadStep:"Retain owned PHP-Wasm packages and both original host reports",requireSuccess:true,maxMiB:160};
	const {a,log}=singleSuccessorUpload(lane);
	return {a,h:{run:lane.run,job:lane.job,attempt:1,verifier,upload:a.id,bytes:a.size_in_bytes,digest:a.digest,log:sha256(log)}};
}
