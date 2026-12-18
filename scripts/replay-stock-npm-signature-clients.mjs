/** @file Re-execute the five installed hosts for both signature authors, including real browser recovery and shutdown. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {createRequire} from "node:module";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {npmContractArchive,npmContractSuites} from "./lib/candidate-npm-contracts.mjs";
import {checkRecordClientTrace,reinstallRecordClients} from "./lib/repaired-npm-record-clients.mjs";
import {signatureBaseline} from "./lib/repaired-npm-signature-deliveries.mjs";
import {signatureReceiptInputs} from "./lib/repaired-npm-signature-inputs.mjs";
import {npmSignatureSuites,signatureLane} from "./lib/successor-npm-signature-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),verify=args[0]==="--verify";
if(verify)args.shift();
const [checkout,product,suite,out,...extra]=args;
assert.ok(out&&!extra.length&&["control","repair"].includes(product)&&npmSignatureSuites.includes(suite));
const repair=product==="repair",inspect=out==="--inspect";
assert.ok(!verify||!inspect);
const saved=verify?await readFile(out,"utf8"):null;
const relative=repair?"package-repair-f3376a0/npm-signatures.json":"successor-c601940/npm-signatures-hosted.json";
const raw=await readFile(new URL("../docs/evidence/"+relative,import.meta.url));
const parent=repair?"2be5f79d97c2efcb92d701a4f0b1c57fa443e5f20c3ce8f8efa00b36b122f4f5":signatureBaseline;
assert.equal(sha256(raw),parent);
const r=JSON.parse(raw).suites[suite],inputs=signatureReceiptInputs(suite,r),h=r.hosted;
const lane=signatureLane(suite,h.run,h.job,repair);
assert.deepEqual([r.suite,r.candidate,r.verifier],[suite,lane.artifactProduct,lane.verifier]);

// The historical control uses the same downstream fixture kit as the repaired replay.
// The uploaded packages and both author identities always come from their own pinned parent.
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{
	assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
};
clean();
const blob=p=>git("show","HEAD:"+p),load=p=>import(pathToFileURL(join(cwd,p)));
const lock=JSON.parse(blob("package-lock.json")),require=createRequire(import.meta.url);
for(const pkg of ["playwright","playwright-core","typescript","vite","react","react-dom","scheduler"])
	assert.equal(require(pkg+"/package.json").version,lock.packages["node_modules/"+pkg].version);
const dir="tests/fixtures/type-corpus/consumers/browser/";
for(const p of ["tests/helpers/type-corpus-browser-build.mjs",...["plain","react","worker-main","worker"].map(n=>dir+n+".mjs")])
	assert.deepEqual(await readFile(join(cwd,p)),blob(p));
const cfg=npmContractSuites[suite],caller=cfg?blob("tests/fixtures/"+cfg.caller).toString():null;
if(cfg)assert.equal(sha256(caller),r.caller);
const a=JSON.parse(corpusApi("artifacts/"+h.upload));
assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[h.upload,h.run,r.verifier,false,h.bytes,h.digest]);
const traces={},rows=[];
await withBoundedCandidateArchive(a,null,lane.maxMiB,async root=>{
	delete process.env.GH_TOKEN;delete process.env.GITHUB_TOKEN;
	const comparison=await readFile(join(root,"comparison.json"));
	assert.equal(sha256(comparison),r.comparison);
	const c=JSON.parse(comparison);
	assert.deepEqual([c.candidate,c.verifier],[r.candidate,r.verifier]);
	for(const [i,route] of ["ordinary-source","reviewed-ir"].entries())
	{
		const relativePath=cfg?suite==="host-null"?"first/npm/"+route:(i?"reviewed":"ordinary")+"/records/handoff":route+"/first/handoff";
		const handoff=join(root,relativePath),facts=await npmContractArchive(handoff,suite,caller,route);
		const old=(r.rows??r.routes)[i],clients=cfg?c.routes[i].named:c.routes[route].consumers;
		assert.equal(old.route??old.path,route);
		for(const [key,value] of Object.entries(facts))assert.deepEqual(value,old[key],key);
		if(cfg)assert.deepEqual(clients,old.named);
		else
		{
			assert.deepEqual([clients.source,clients.nodeSource],[old.source,old.nodeSource]);
			assert.deepEqual([clients.profiles["node-typescript"],clients.profiles["node-javascript"]],[old.typed,old.node]);
			for(const [profile,b] of Object.entries(old.browsers))assert.equal(sha256(canonicalJson(clients.profiles[profile])),b.digest);
		}
		rows.push({route,facts,hosted: sha256(canonicalJson(clients))});
		if(inspect)continue;
		if(verify)
		{
			const trace=JSON.parse(saved).traces[route];
			checkRecordClientTrace(clients,trace);
			traces[route]=trace;
			continue;
		}
		const scratch=await mkdtemp(join(tmpdir(),"lb-stock-signature-"));
		try
		{
			await reinstallRecordClients({
				load,handoff,scratch,route,facts,lock
				, fin: suite==="fin-callbacks",specialized: suite==="specializations"
				, contractSuite: cfg?suite:undefined,contractCaller: caller
			},{route,clients},traces,cwd);
			assert.equal(traces[route].hosted,rows[i].hosted);
			console.log(product,suite,route,"five named clients verified",traces[route].local);
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
});
clean();
if(inspect)console.log(product,suite,"authenticated both handoffs; no application execution");
else
{
	assert.deepEqual(Object.keys(traces),["ordinary-source","reviewed-ir"]);
	const receipt=canonicalJson({
		scope: "stock-npm-signature-process-audit",product,suite,parent,inputs
		, kit: workshopPackageProduct,upload: h.upload,comparison: r.comparison
		, rows,traces
	});
	if(verify)assert.equal(sha256(saved),sha256(receipt));
	else await writeFile(out,receipt,{flag: "wx"});
	console.log(verify?"Reconstructed signature process audit":"Installed signature process audit",sha256(receipt));
}
