/** @file Authenticate and independently consume the original named PHP-Wasm Ticket packages. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {reprojectTicket} from "./lib/candidate-zend-ticket-archive.mjs";
import {checkTicketUpload,ticketLane as lane} from "./lib/candidate-zend-ticket-origin.mjs";

const [checkout,phpHost,phpTar,out,input,...extra]=process.argv.slice(2);
assert.ok(checkout && phpHost && phpTar && out && !extra.length,"CANDIDATE PHP_HOST PHP_TARBALL NEW_RECEIPT [ORIGINAL_ZIP]");
const candidate=await realpath(checkout),host=await realpath(phpHost),tar=await realpath(phpTar),dest=resolve(out),saved=input?await realpath(input):null;
const lean=await realpath(process.env.LEAN_BRIDGE_LEAN_PREFIX),repo=fileURLToPath(new URL("../",import.meta.url));
const run=promisify(execFile),load=p=>import(pathToFileURL(join(candidate,p))),json=async p=>JSON.parse(await readFile(p));
const git=async(cwd,args)=>(await run("git",args,{cwd,encoding: "buffer",maxBuffer: 8<<20})).stdout;
assert.equal((await git(candidate,["rev-parse","HEAD"])).toString().trim(),corpusCandidate);
assert.equal((await git(candidate,["status","--porcelain","--untracked-files=no"])).length,0);
const pin=async p=>{assert.deepEqual(await readFile(join(repo,p)),await git(repo,["show",lane.verifier+":"+p]),p);};
for(const p of [
	"tests/fixtures/candidate-zend-ticket/consumer.php"
	, "tests/fixtures/candidate-zend-ticket/installed.mjs"
	, "scripts/run-candidate-zend-ticket.mjs"
	, "scripts/check-candidate-zend-ticket.mjs"
	, "scripts/build-candidate-zend-ticket.mjs"
	, "scripts/lib/candidate-zend-ticket-npm.mjs"
	, "scripts/lib/candidate-zend-ticket-reports.mjs"
	, "scripts/lib/candidate-zend-npm-install.mjs"
	, "scripts/lib/candidate-zend-worker-deploy.mjs"
	, "tests/helpers/staged-quote-project.mjs"
	, "docs/evidence/candidate-226b7fe8/zend-ticket-local.json"
])await pin(p);
const api=p=>JSON.parse(corpusApi(p)),original=api("runs/"+lane.run),job=singleAttemptJob(api,original);
const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.equal(list.total_count,1);
const a=api("artifacts/"+list.artifacts[0].id),log=corpusApi("jobs/"+job.id+"/logs");
const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
checkTicketUpload(original,job,list,a,events);
const origin={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const baseline=await json(join(repo,"docs/evidence/candidate-226b7fe8/zend-ticket-local.json"));
process.chdir(candidate);
const evidence=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async dir=>{
	const scratch=await mkdtemp(join(tmpdir(),"ticket-replay-"));
	try
	{
		const tools=await json(join(dir,"toolchain.json")),summary=await json(join(dir,"verified.json"));
		assert.deepEqual([tools.candidate,tools.verifier,tools.node],[corpusCandidate,lane.verifier,"v"+process.versions.node]);
		assert.match(tools.lean,/4\.32\.2.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);assert.match(tools.emcc,/3\.1\.68/u);
		assert.match(tools.chromium,/Chrom(e|ium).*\d/u);assert.match(tools.composer,/Composer version 2\./u);assert.match(tools.npm,/^\d+\.\d+\.\d+$/u);
		const routes={},files=["toolchain.json","verified.json"],pairs=[];
		for(const route of ["ordinary","reviewed"])for(const pass of ["first","second"])
		{
			const n=pass+"-"+route;pairs.push(join(dir,n,"release"),join(dir,"named-"+n+".json"));
		}
		const originalSummary=join(scratch,"summary.json");
		await run(process.execPath,[join(repo,"scripts/check-candidate-zend-ticket.mjs"),originalSummary,...pairs]);
		assert.deepEqual(await readFile(originalSummary),await readFile(join(dir,"verified.json")));
		assert.deepEqual([summary.caller,summary.driver],[baseline.caller,baseline.driver]);
		for(const route of ["ordinary","reviewed"])for(const pass of ["first","second"])
		{
			const n=pass+"-"+route,base=join(dir,n),work=join(scratch,n);await mkdir(work);
			const {row,files: members}=await reprojectTicket(base,route,load,lean,work);
			const q=summary.routes[route];assert.deepEqual([row.tree,row.receipt,row.archives],[baseline.routes[route].tree,q.receipt,q.archives]);
			const report=join(work,"observed.json");
			await run(process.execPath,[join(repo,"scripts/run-candidate-zend-ticket.mjs"),candidate,join(base,"release"),host,tar,route,report],{timeout: 360000,maxBuffer: 2<<20});
			const observed=await readFile(report);assert.deepEqual(observed,await readFile(join(dir,"named-"+n+".json")),n);
			row.installed=sha256(observed);assert.equal(row.installed,q.report);
			if(routes[route])assert.deepEqual(row,routes[route]);else routes[route]=row;
			files.push("named-"+n+".json",...members.map(m=>n+"/"+m));console.log(n+": regenerated three exact archives and matched sixteen installed calls");
		}
		assert.deepEqual((await nativeArtifactPaths(dir)).sort(),files.sort());
		return {
			schemaVersion: 1
			, scope: "hosted-php-wasm-ticket-replay"
			, candidate: corpusCandidate
			, verifier: lane.verifier
			, origin
			, tools
			, caller: summary.caller
			, driver: summary.driver
			, summary: sha256(await readFile(originalSummary))
			, routes
			, builds: 4
			, regeneratedArchives: 12
			, independentExecutions: 64
		};
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
});
await writeFile(dest,canonicalJson(evidence),{flag: "wx"});console.log("Authenticated PHP-Wasm Ticket replay: "+sha256(canonicalJson(evidence)));
