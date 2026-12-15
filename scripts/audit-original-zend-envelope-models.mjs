/** @file Check every original cold Envelope model against the proposed full repaired checker without compiling or executing uploaded code. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {checkEnvelopeUpload,envelopeLane as lane} from "./lib/candidate-zend-envelope-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {repairedZendEnvelopeInputs} from "./lib/repaired-zend-envelope-build.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedZendEnvelopeInputs(cwd),api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100"),a=api("artifacts/16365313988"),log=corpusApi("jobs/"+lane.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));assert.equal(job.id,lane.job);checkEnvelopeUpload(run,job,list,a,events);const models=await withBoundedCandidateArchive(a,null,48,async root=>{
	const receipts=(await nativeArtifactPaths(root)).filter(p=>p.endsWith("/package-set-receipt.json"));assert.equal(receipts.length,4);const rows=[];for(const file of receipts)
	{
		const route=file.includes("ordinary-source")?"ordinary-source":"reviewed-ir",pass=file.startsWith("first-")?"first":"second",{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,file)}),component=receipt.packages.find(p=>p.role==="component"),raw=await readFile(join(root,dirname(file),component.artifacts[0].path)),files=readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 72<<20}),modelRaw=files.get("compiled/model.json"),model=JSON.parse(modelRaw),native=JSON.parse(files.get("compiled/php-wasm-component.json"));assert.equal(modelRaw.toString(),canonicalJson(model));assert.equal(sha256(modelRaw),inputs.history.routes[route].model);const contract=inputs.checkModel(model,route);assert.equal(native.metadataSha256,sha256(files.get("compiled/metadata.json")));assert.equal(native.runtimeIdentity,inputs.history.routes[route].runtime);assert.deepEqual(native.wasmLibrary,{bytes: files.get("compiled/"+native.library).length,sha256: sha256(files.get("compiled/"+native.library))});rows.push({pass,route,model: sha256(modelRaw),receipt: result.receiptSha256,contract});
	}assert.equal(new Set(rows.map(r=>r.pass+"/"+r.route)).size,4);return rows;
});const result={scope: "original-full-envelope-model-preaudit-not-installed-credit",hosted: {run: lane.run,job: lane.job,verifier: lane.verifier},log: sha256(log),upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},models};await writeFile(resolve(destination),canonicalJson(result),{flag: "wx"});console.log("Verified all four original full Envelope models "+sha256(canonicalJson(result)));
