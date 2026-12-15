/** @file Authenticate the hosted PHP-Wasm successor and independently reinstall its four real package sets. */
import assert from "node:assert/strict";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {pullsInstallVerdict} from "./lib/candidate-pulls-install-verdict.mjs";
import {priorPullsProduct,pullsProduct} from "./lib/candidate-zend-pulls-project.mjs";
import {singleAttemptJob,checkUploadEvent} from "./lib/candidate-actions-upload.mjs";
import {pullsOrigin,verifiedPullsSignatures} from "./lib/successor-php-wasm-pulls.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {checkPullsCompiles,checkPullsDeployments,earlierZendPulls} from "./lib/repaired-zend-pulls-builds.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {pullsFixturePins} from "./lib/candidate-zend-pulls-project.mjs";

const [tarball,output,mode,runId,...extra]=process.argv.slice(2),repair=mode==="--repair",numeric=s=>/^[1-9]\d*$/u.test(s)&&Number.isSafeInteger(Number(s));
assert.ok(output&&(repair?extra.length===1&&numeric(extra[0])&&numeric(runId):!extra.length&&((!mode&&!runId)||(mode==="--unified"&&numeric(runId)))),"Expected engine tarball, new output file [--unified RUN_ID | --repair RUN_ID JOB_ID]");
const product=repair?workshopPackageProduct:mode?pullsProduct:priorPullsProduct,verifier=repair?"de5eaa295c133d9cf1963fc5cfc88f00b035240c":mode?pullsOrigin.verifier:"2d2fe6ba673695ed8e0bfc3bdc05e43660c26c84",id=repair?49082976781:mode?pullsOrigin.run:48863225420;
if(mode)assert.equal(Number(runId),id,"Wrong PHP-Wasm iterator run");
if(repair)assert.equal(Number(extra[0]),150981953296,"Wrong repaired PHP-Wasm iterator job");
const get=p=>JSON.parse(corpusApi(p)),run=get("runs/"+id),repo="seanmorris/lean-bridge",tag="ci/vo1224-"+(repair?"repaired-zend-pulls":mode?"unified-zend-pulls":"zend-pulls-successor")+"/"+verifier;
assert.deepEqual([run.id,run.run_attempt,run.status,run.conclusion,run.event,run.head_sha,run.head_branch,run.path],
	[id,1,"completed","success","create",verifier,tag,".github/workflows/candidate-zend-envelope.yml"]);
assert.deepEqual([run.repository.full_name,run.head_repository.full_name],[repo,repo]);
const only=xs=>{assert.equal(xs.length,1);return xs[0];};
const job=singleAttemptJob(get,run);
assert.deepEqual([job.run_id,job.head_sha,job.name,job.conclusion],[id,verifier,"Reproducible PHP-Wasm iterator packages in Node and Chromium","success"]);
for(const name of ["Verify successor iterator packages on both routes and hosts","Retain iterator package sets, original producer logs and installed checks"])
	assert.equal(only(job.steps.filter(s=>s.name===name)).conclusion,"success");
const a=only(get("runs/"+id+"/artifacts?per_page=100").artifacts);
assert.deepEqual([a.name,a.expired,a.workflow_run.id,a.workflow_run.head_sha,a.workflow_run.head_branch,a.workflow_run.repository_id,a.workflow_run.head_repository_id],
	["successor-zend-pulls-"+product+"-"+verifier,false,id,verifier,tag,run.repository.id,run.repository.id]);
let events,logHash;
if(mode)
{
	assert.equal(job.id,repair?Number(extra[0]):pullsOrigin.job);
	assert.ok(job.labels.includes("ubuntu-24.04"));assert.equal(job.runner_group_name,"GitHub Actions");
	const raw=corpusApi("jobs/"+job.id+"/logs"),log=raw.toString();logHash=sha256(raw);
	events=log.split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
	checkUploadEvent(events,a);
}
await withBoundedCandidateArchive(a,null,160,async root=>{
	const manifest=join(root,"builds.json"),pins=await readFile(manifest),trusted=JSON.parse(pins);
	assert.equal(trusted.revision,product);const buildEvents=[],old=repair?await earlierZendPulls():null;
	if(repair)checkPullsCompiles(old,trusted);
	for(const route of ["ordinary-source","reviewed-ir"])for(const pass of ["a","b"])
	{
		const dir=join(root,pass+"-"+route),hash=trusted.routes[route][pass];
		const log=await readFile(join(dir,"producer.log"),"utf8");
		assert.deepEqual([...log.matchAll(/^(\S+) verified package set: (\w+)$/gmu)].map(m=>m.slice(1)),[[route,hash]]);
		assert.equal(sha256(await readFile(join(dir,"release/package-set-receipt.json"))),hash);
		if(repair)
{
			const capture=trusted.captures.find(c=>c.pass===pass&&c.route===route),project=join(dir,"project"),reviewed=route==="reviewed-ir";
			assert.equal(await readFile(join(dir,"build-capture.json"),"utf8"),canonicalJson(capture));assert.equal(capture.packageSet,hash);
			assert.deepEqual(await nativeArtifactPaths(project),["Ledger.lean","Pulls.lean","lean-bridge.exports.json","lean-toolchain","lakefile.toml",...reviewed?["public.binding-ir.json"]:[]].sort());
			for(const [name,source] of [["Ledger.lean","php-wasm-sync-io/Ledger.lean"],["Pulls.lean","javascript-immediate/Pulls.lean"],["lean-toolchain","php-wasm-sync-io/lean-toolchain"]])
				assert.equal(sha256(await readFile(join(project,name))),pullsFixturePins["tests/fixtures/"+source]);
			const lake=await readFile(new URL("../tests/fixtures/php-wasm-sync-io/lakefile.toml",import.meta.url));assert.equal(sha256(lake),pullsFixturePins["tests/fixtures/php-wasm-sync-io/lakefile.toml"]);
			assert.equal(await readFile(join(project,"lakefile.toml"),"utf8"),lake.toString()+'\n[[lean_lib]]\nname = "Pulls"\n');
			assert.equal(sha256(await readFile(join(project,"lean-bridge.exports.json"))),capture.config);
			if(reviewed)assert.equal(sha256(await readFile(join(project,"public.binding-ir.json"))),capture.review);
}
		buildEvents.push([pass,route,hash].join(" "));
	}
	if(events)assert.deepEqual(events.filter(e=>/^[ab] (ordinary-source|reviewed-ir) [a-f0-9]{64}$/u.test(e)),buildEvents);
	const hostBytes=await readFile(join(root,"installed.json")),host=JSON.parse(hostBytes);
	assert.deepEqual([host.revision,host.pins,host.verdict],[product,sha256(pins),pullsInstallVerdict(host.reports,trusted)]);
	assert.deepEqual([host.verdict.status,host.verdict.changed,host.verdict.installedRuns],["passed-local-check",{},64]);
	if(repair)checkPullsDeployments(old,trusted,host);
	const dest=join(root,"independent-replay.json"),cmd=fileURLToPath(new URL("./check-candidate-zend-pulls-install.mjs",import.meta.url));
	process.stdout.write(runCleanStockApplication(process.execPath,[cmd,root,resolve(tarball),dest,"--pins",manifest,sha256(pins)],{timeout: 0}));
	const replayBytes=await readFile(dest),local=JSON.parse(replayBytes);
	assert.deepEqual([local.revision,local.pins,local.clients,local.sources,local.trace,local.reports,local.verdict],
		[host.revision,host.pins,host.clients,host.sources,host.trace,host.reports,host.verdict]);
	const provenance={run: id,attempt: 1,job: job.id,upload: a.id,digest: a.digest,bytes: a.size_in_bytes,...repair?{log: logHash}:{}};
	const receipt={
		product,verifier,provenance,pins: trusted
		, hostedReceipt: sha256(hostBytes),replayReceipt: sha256(replayBytes)
		, hostedTools: host.tools,localTools: local.tools
		, trace: host.trace,clients: host.clients,reports: host.reports
		, signatures: ["php-wasm/iterator/ordinary-source/signature","php-wasm/iterator/reviewed-ir/signature"]
	};
	if(repair)
{checkPullsDeployments(old,trusted,local);assert.deepEqual(receipt.signatures,old.signatures);}
	else if(mode)verifiedPullsSignatures(receipt);
	await writeFile(resolve(output),canonicalJson(receipt),{flag: "wx"});
	console.log("64 independently repeated installed observations agree with the 64 hosted observations");
});
