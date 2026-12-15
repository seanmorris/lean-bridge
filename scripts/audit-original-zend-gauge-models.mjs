/** @file Authenticate all six old standalone Gauge handoffs and check complete actual compiler models before launching a repaired compiler. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {gaugeLane,gaugeUpload} from "./lib/candidate-zend-gauge-origin.mjs";
import {zendGaugeAuthors} from "./lib/candidate-zend-gauge-inputs.mjs";
import {repairedZendGaugeInputs,checkZendGaugeModel} from "./lib/repaired-zend-gauge-build.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);const cwd=await realpath(checkout),inputs=await repairedZendGaugeInputs(cwd),history=inputs.history,lane=gaugeLane,api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run),list=api("runs/"+lane.run+"/artifacts?per_page=100"),a=api("artifacts/"+history.origin.upload),log=corpusApi("jobs/"+lane.job+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));gaugeUpload(run,job,list,a,events);assert.deepEqual({run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},history.origin);const rows=await withBoundedCandidateArchive(a,null,32,async root=>{
	const rows=[];for(const route of zendGaugeAuthors)
	{
		const author=await inputs.prepare(route);try
		{
			for(const pass of ["first","second"])
			{
				const dir=join(root,pass,route),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")}),archives={},members={};assert.deepEqual(receipt.profiles.map(p=>p.id),["php-wasm-zend-host-io-v1"]);for(const pkg of receipt.packages)
				{
					assert.equal(pkg.artifacts.length,1);const [a]=pkg.artifacts,raw=await readFile(join(dir,a.path));assert.deepEqual([raw.length,sha256(raw)],[a.bytes,a.sha256]);archives[pkg.role]=a.sha256;if(pkg.role!=="api")members[pkg.role]=readClosedPackageTarGz(raw,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
				}const component=members.component,documents=Object.fromEntries(Object.entries({api: "metadata/binding-ir.json",evidence: "metadata/compiler.json",build: "metadata/wasm-build.json",hostImports: "metadata/host-imports.json"}).map(([key,path])=>[key,JSON.parse(component.get(path))])),contract=await checkZendGaugeModel(documents,route,author.configuration,inputs),old=history.independent.rows[route];assert.deepEqual([result.receiptSha256,archives,contract.identity,contract.binding,contract.site],[old.receipt,old.archives,old.identity,old.binding,old.site]);assert.deepEqual([sha256(component.get("internal/component.wasm")),sha256(component.get("internal/host-domain.wasm"))],[old.core,old.broker]);assert.deepEqual([documents.build.componentIntegrity,documents.build.brokerIntegrity],[old.core,old.broker]);assert.equal(JSON.parse(members.runtime.get("package.json")).leanBridge.runtimeIdentity,old.runtime);rows.push({route,pass,receipt: result.receiptSha256,archives,contract,documents});
			}
		}finally
		{await author.cleanup();}
	}return rows;
});const result={scope: "original-full-standalone-gauge-model-preaudit-not-installed-credit",hosted: {run: lane.run,job: lane.job,verifier: lane.verifier},log: sha256(log),upload: {id: a.id,bytes: a.size_in_bytes,digest: a.digest},rows},raw=canonicalJson(result);await writeFile(resolve(destination),raw,{flag: "wx"});console.log("Verified all six complete original standalone Gauge compiler models "+sha256(raw));
