/** @file Intake only a successful, authenticated independent run. Never edit the ledger or infer credit from an in-flight archive. */
import assert from "node:assert/strict";
import {mkdir,readFile,readdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {zendCallbackInputs} from "./lib/candidate-zend-refined-callbacks.mjs";
import {callbackIndependent,callbackProducer,zendCallbackReceiptKeys,checkFreshCallbackRecord} from "./lib/candidate-zend-callback-receipt.mjs";
import {directFinRoutes as routes} from "./lib/candidate-direct-fin.mjs";

const [checkout,run,job,dest,...rest]=process.argv.slice(2);assert.ok(checkout&&/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&dest&&!rest.length);
const ids={run: Number(run),job: Number(job)},suites=["fin","subtype"],output=resolve(dest);
assert.notEqual(ids.run,callbackProducer.run);assert.notEqual(ids.job,callbackProducer.job);
const spec={
	verifier: callbackIndependent
	, tag: "ci/vo1224-zend-refined-callbacks-replay/"
	, workflow: "candidate-zend-callbacks-replay.yml"
	, title: "Reinstall both callback refinements in Node and Chromium without the SDK"
	, groups: ["receipt"]
	, steps: ["Prepare the consumer tools without the producer runtime or SDK","Authenticate four uploads and run fresh relocated installs","Retain authenticated summaries and independent installed observations"]
	, uploads: {receipt: ["zend-callbacks-reinstalled-",128]}
	, /**
	 * Verify the recorded callback tool versions and both author batches.
	 *
	 * @param events - Ordered hosted job messages.
	 */
	checkOrder(events){
		const lines=[],comparison={};
		for(const s of suites)
		{
			const prefix=s+": independently reinstalled all eight original/boundary clients across both clean builds of both routes: ";
			const found=events.filter(x=>x.startsWith(prefix));assert.equal(found.length,1);lines.push(found[0]);
			comparison[s]=found[0].slice(prefix.length);assert.match(comparison[s],/^[a-f0-9]{64}$/u);
		}
		assert.deepEqual(events.filter(l=>lines.includes(l)),lines);return {series: {},comparison};
	}
};
const origin=fetchCandidateTrialOrigin(spec,ids),a=origin.uploads.receipt;
const data=await withBoundedCandidateArchive(a,null,128,async root=>{
	const files=[],keys=[],summaries={},originalUploads=new Set();let producerLog;
	for(const suite of suites)
{
		const inputs=await zendCallbackInputs(checkout,suite);
		const file=suite+".json",bytes=await readFile(join(root,file)),r=JSON.parse(bytes);
		assert.equal(bytes.toString(),canonicalJson(r));assert.equal(sha256(bytes),origin.comparison[suite]);
		keys.push(...zendCallbackReceiptKeys(r,suite,inputs));files.push(file);summaries[suite]=bytes;
		if(producerLog!==undefined)assert.equal(r.log,producerLog);producerLog=r.log;
		for(const route of routes)
{
			originalUploads.add(r.hosted.uploads[route].id);
			for(const pass of ["first","second"])for(const row of r.routes[route].trials[pass].clients["php-wasm"].rows)
{
				const f=[suite,route,pass,row.id].join("-")+".json";
				assert.equal(checkFreshCallbackRecord(await readFile(join(root,f)),r,suite,route,pass,row,inputs),f);files.push(f);
}
}
}
	assert.equal(originalUploads.size,4);assert.ok(!originalUploads.has(a.id));assert.deepEqual((await readdir(root)).sort(),files.sort());
	assert.equal(keys.length,8);assert.equal(new Set(keys).size,8);
	return {summaries,summary: {...ids,attempt: 1,artifact: a.id,bytes: a.size_in_bytes,digest: a.digest,log: origin.log,receipts: origin.comparison,keys}};
});
await mkdir(output);
for(const s of suites)await writeFile(join(output,"zend-callback-"+s+".json"),data.summaries[s],{flag: "wx"});
await writeFile(join(output,"verification.json"),canonicalJson(data.summary),{flag: "wx"});
console.log(JSON.stringify(data.summary));
