/** Extract the repaired handoffs only after reproducing their recorded, hosted comparison. */
import assert from "node:assert/strict";
import {cp,mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedSignatureOrigin,managedSignatureVerifier} from "./lib/installed-managed-signature-origin.mjs";
import {inspectManagedSignatureBuilds} from "./lib/repaired-managed-signature-builds.mjs";
const [suite,destination,saved,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);
const {artifact,comparison,hosted}=managedSignatureOrigin(suite),dest=resolve(destination),stage=await mkdtemp(join(dirname(dest),".managed-signature-stage-"));
try{
	await withBoundedCandidateArchive(artifact,saved&&resolve(saved),320,async root=>{
		const r=await inspectManagedSignatureBuilds(suite,root,managedSignatureVerifier),raw=await readFile(join(root,"comparison.json"));
		assert.equal(sha256(raw),comparison);assert.equal(raw.toString(),canonicalJson(r));
		for(const row of r.rows){
			const target=join(stage,row.route);await mkdir(target);await cp(join(root,row.route,"handoff"),join(target,"handoff"),{recursive:true,errorOnExist:true,force:false});
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath:join(target,"handoff/package-set-receipt.json")});
			assert.equal(result.receiptSha256,row.builds[0].receipt);assert.deepEqual(Object.fromEntries(receipt.packages.map(p=>[p.target,p.artifacts])),row.builds[0].archives);
		}
		await writeFile(join(stage,"producer.json"),canonicalJson({...r,comparison,hosted}),{flag:"wx"});
	});await mkdir(dest);await rename(stage,dest);
}finally{await rm(stage,{recursive:true,force:true});}
console.log("Authenticated repaired",suite,"upload",hosted.upload);
