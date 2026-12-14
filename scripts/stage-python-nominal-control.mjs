/** @file Recheck original complete Python nominal wheels and all retained two-build/two-interpreter records before staging full APIs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {checkNominalPrimitiveSubtypePythonCiRecords} from "../tests/helpers/nominal-primitive-subtype-python-ci-report.mjs";
import {nominalPrimitiveSubtypePythonRecords} from "../tests/helpers/nominal-primitive-subtype-python-report.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {fetchPythonNominalOriginal,pythonNominalOriginalHash,pythonNominalRoutes} from "./lib/python-nominal-original.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout);assert.equal(cwd,await realpath(process.cwd()));const git=(...args)=>execFileSync("git",args,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const out=resolve(destination),{old,artifact,log}=fetchPythonNominalOriginal();await mkdir(out);const read=async file=>{const b=await readFile(file),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));return v;},save=(f,v)=>writeFile(f,canonicalJson(v),{flag: "wx"}),records={};
await withBoundedCandidateArchive(artifact,null,512,async root=>{
	for(const route of pythonNominalRoutes)
	{
		const folder=join(root,"nominal-primitive-subtype-python-ci",route+"-full"),dir=join(folder,"records",route,"full"),original=old.routes.find(r=>r.route===route&&r.mode==="full"),tap=await readFile(join(folder,"run.tap")),checked=await checkNominalPrimitiveSubtypePythonCiRecords({route,mode: "full",producer: corpusCandidate,directory: dir,tap: join(folder,"run.tap"),glibc: "2.38"},{tap: tap.toString(),runtime: original.runtime,read: p=>readFile(join(dir,p))});assert.deepEqual(await read(join(folder,"verification.json")),checked);assert.deepEqual({...checked,tapSha256: sha256(tap),receiptSha256: sha256(await readFile(join(dir,"handoff/package-set-receipt.json")))},original);const wheel=await read(join(dir,"wheel.json"));assert.deepEqual(await nativeArtifactPaths(dir),nominalPrimitiveSubtypePythonRecords(route,wheel).sort());const data={configuration: await read(join(dir,"configuration.json")),review: await read(join(dir,"expected.binding-ir.json")),model: await read(join(dir,"build-0/model.json")),receipt: await read(join(dir,"handoff/package-set-receipt.json")),wheel};const retained=join(out,route,"handoff");await mkdir(join(retained,"archives"),{recursive: true});for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256",wheel.archive.path])await copyFile(join(dir,"handoff",name),join(retained,name));await save(join(out,route,"data.json"),data);const caller=await readFile(join(dir,"consumer.py"));assert.deepEqual(caller,git("show",corpusCandidate+":tests/fixtures/nominal-primitive-subtype-consumers/python.py"));if(route==="ordinary")
		{await writeFile(join(out,"consumer.py"),caller,{flag: "wx"});await save(join(out,"api.binding-ir.json"),data.review);}else assert.deepEqual(await readFile(join(out,"api.binding-ir.json")),Buffer.from(canonicalJson(data.review)));records[route]={original,data};console.log("Authenticated original Python nominal full API "+route+" "+sha256(canonicalJson(data)));
	}
});await save(join(out,"origin.json"),{schemaVersion: 1,product: corpusCandidate,acceptance: pythonNominalOriginalHash,hosted: old.hosted,log,records});console.log("Authenticated both complete original Python nominal parameter packages.");
