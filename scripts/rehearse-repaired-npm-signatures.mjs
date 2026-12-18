/** @file Run the named Node and TypeScript consumers of both original handoffs; independently check the hosted browser transcripts. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {npmContractArchive,npmContractSuites} from "./lib/candidate-npm-contracts.mjs";
import {signatureBaseline} from "./lib/repaired-npm-signature-deliveries.mjs";
import {signatureReceiptInputs} from "./lib/repaired-npm-signature-inputs.mjs";
import {replayNamedSignatureConsumers} from "./lib/successor-npm-signature-replay.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,suite,out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length);
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd});assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const load=p=>import(pathToFileURL(join(cwd,p)));
const raw=await readFile(new URL("../docs/evidence/successor-c601940/npm-signatures-hosted.json",import.meta.url));assert.equal(sha256(raw),signatureBaseline);
const r=JSON.parse(raw).suites[suite],inputs=signatureReceiptInputs(suite,r),cfg=npmContractSuites[suite],caller=cfg?git("show","HEAD:tests/fixtures/"+cfg.caller).toString():null;
if(cfg)assert.equal(sha256(caller),r.caller);
const h=r.hosted,a=JSON.parse(corpusApi("artifacts/"+h.upload));assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[h.upload,h.run,r.verifier,false,h.bytes,h.digest]);
const repos=await withBoundedCandidateArchive(a,null,100,async root=>{
	const bytes=await readFile(join(root,"comparison.json"));assert.equal(sha256(bytes),r.comparison);const c=JSON.parse(bytes),replays=[];
	for(const [i,route] of ["ordinary-source","reviewed-ir"].entries())
	{
		const handoff=join(root,cfg?suite==="host-null"?"first/npm/"+route:(i?"reviewed":"ordinary")+"/records/handoff":route+"/first/handoff");
		const f=await npmContractArchive(handoff,suite,caller,route),old=(r.rows??r.routes)[i];assert.deepEqual([f.receipt,f.component,f.runtime,f.sourceTree],[old.receipt,old.component,old.runtime,old.sourceTree]);
		const before=cfg?c.routes[i].named:c.routes[route].consumers,scratch=await mkdtemp(join(tmpdir(),"lb-npm-signature-control-"));
		try
		{
			const named=await replayNamedSignatureConsumers({load,handoff,scratch,facts: f,route,fin: suite==="fin-callbacks",specialized: suite==="specializations",contractSuite: cfg?suite:undefined,contractCaller: caller,lock: JSON.parse(git("show","HEAD:package-lock.json"))},before);
			const p=named.profiles;replays.push({route,receipt: f.receipt,node: p["node-javascript"].observation,ts: p["node-typescript"].result,localNode: process.version,installed: p["node-javascript"].resolved,browserPhases: Object.fromEntries(["browser-javascript","browser-react","browser-worker"].map(k=>[k,p[k].phases.length]))});
		}finally
{await rm(scratch,{recursive: true});}
	}
	return replays;
});
await writeFile(out,canonicalJson({scope: "historical-named-npm-signature-controls",suite,inputs,parent: signatureBaseline,upload: h.upload,replays: repos}),{flag: "wx"});console.log(suite+": both historical installs passed");
