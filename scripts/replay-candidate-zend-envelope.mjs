/** @file Independently verify the author, regenerate twelve original archives and replay all installed field calls. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {reprojectEnvelope} from "./lib/candidate-zend-envelope-archive.mjs";
import {checkEnvelopeUpload,envelopeLane as lane} from "./lib/candidate-zend-envelope-origin.mjs";

const [mode,checkout,phpHost,phpTarball,out,input,...extra]=process.argv.slice(2),hosted=mode==="--hosted";
assert.ok((hosted||mode==="--local") && checkout && phpHost && phpTarball && out && (hosted||input) && !extra.length);
const candidate=await realpath(checkout),host=await realpath(phpHost),tarball=await realpath(phpTarball),dest=resolve(out),saved=input?await realpath(input):null;
const leanPrefix=await realpath(process.env.LEAN_BRIDGE_LEAN_PREFIX);
const run=promisify(execFile),repo=fileURLToPath(new URL("../",import.meta.url)),load=p=>import(pathToFileURL(join(candidate,p)));
const json=async p=>JSON.parse(await readFile(p)),hash=v=>sha256(canonicalJson(v));
const git=(cwd,args)=>run("git",args,{cwd,encoding: "buffer",maxBuffer: 8<<20}).then(v=>v.stdout);
assert.equal((await git(candidate,["rev-parse","HEAD"])).toString().trim(),corpusCandidate);
assert.equal((await git(candidate,["status","--porcelain","--untracked-files=no"])).length,0);
const pin=async p=>{const b=await git(repo,["show",lane.verifier+":"+p]);assert.deepEqual(await readFile(join(repo,p)),b,p);return b;};
for(const p of [
	"tests/fixtures/candidate-zend-envelope/consumer.php"
	, "tests/fixtures/candidate-zend-envelope/installed.mjs"

	, "scripts/probe-candidate-zend-envelope.mjs"
	, "scripts/check-candidate-zend-envelope.mjs"
	, "scripts/build-candidate-zend-envelope.mjs"
	, "scripts/lib/candidate-zend-npm-install.mjs"
	, "scripts/lib/candidate-zend-worker-deploy.mjs"])await pin(p);
const baseline=JSON.parse(await pin("docs/evidence/candidate-226b7fe8/zend-envelope-local.json"));
process.chdir(candidate);
/**
 * Inspect the original release handoff and its recorded producer inputs.
 *
 * @param dir - Working directory for the selected host.
 * @param origin - Verified producer and upload identities.
 */
async function inspect(dir,origin)
{
	const local=await mkdtemp(join(tmpdir(),"zend-envelope-replay-"));
	try
	{
		const claimed=await json(join(dir,"verified.json"));
		const verifyScript=join(repo,"scripts/check-candidate-zend-envelope.mjs"),probe=join(repo,"scripts/probe-candidate-zend-envelope.mjs");
		await run(process.execPath,[verifyScript,dir,join(local,"original.json")]);
		assert.deepEqual(claimed,await json(join(local,"original.json")));assert.equal(claimed.candidate,corpusCandidate);
		const files=["verified.json"],routes={},tools=hosted?await json(join(dir,"toolchain.json")):null;
		if(hosted)
		{
			assert.deepEqual([tools.candidate,tools.verifier],[corpusCandidate,lane.verifier]);
			assert.match(tools.lean,/Lean .*4\.32\.2/u);assert.match(tools.node,/^v22\./u);assert.match(tools.npm,/^\d+\.\d+\.\d+$/u);
			assert.match(tools.chromium,/Chrom(e|ium).*\d/u);assert.match(tools.composer,/Composer version 2\./u);assert.match(tools.emcc,/3\.1\.68/u);
			files.push("toolchain.json");
		}
		for(const route of ["ordinary-source","reviewed-ir"])
		{
			let first;
			for(const pass of ["first","second"])
			{
				const n=pass+"-"+route,base=join(dir,n),p=await reprojectEnvelope(base,route,load,leanPrefix);
				const e=claimed.routes[route],b=baseline.routes[route],q=p.fact;
				assert.deepEqual([q.tree,q.source,q.review],[b.tree,b.source,b.review]);
				assert.deepEqual([q.receipt,q.archives],[e.receipt,e.archives]);
				if(hosted)assert.equal("v"+p.packing.nodeVersion,tools.node);
				files.push(...p.files.map(f=>n+"/"+f),"named-"+n+".json");
				const file=join(local,n+".json");
				await run(process.execPath,[probe,candidate,base,host,tarball,file],{timeout: 360000,maxBuffer: 2<<20});
				const observed=await readFile(file);
				assert.deepEqual(observed,await readFile(join(dir,"named-"+n+".json")),n);
				const h=sha256(observed);assert.equal(h,e.perBuildReport);
				const row={...q,model: p.model,binding: p.binding,wasm: p.wasm,runtime: p.runtime,loader: p.loader,installed: h};
				if(first)assert.deepEqual(row,first);else first=row;
				console.log(n+": three original archives regenerated, sixteen installed executions reproduced");
			}
			routes[route]=first;
		}
		if(hosted)assert.deepEqual((await nativeArtifactPaths(dir)).sort(),files.sort(),"unexpected or missing uploaded files");
		return {
			schemaVersion: 1
			, scope: hosted?"hosted-php-wasm-recursive-field-replay":"local-php-wasm-recursive-field-replay"
			, candidate: corpusCandidate
			, verifier: lane.verifier
			, origin
			, tools
			, caller: claimed.caller
			, driver: claimed.driver
			, summary: hash(claimed)
			, routes
			, builds: 4,regeneratedArchives: 12,independentExecutions: 64};
	}finally
	{await rm(local,{recursive: true,force: true});}
}
let evidence;
if(hosted)
{
	const api=p=>JSON.parse(corpusApi(p)),original=api("runs/"+lane.run),job=singleAttemptJob(api,original);
	const list=api("runs/"+lane.run+"/artifacts?per_page=100");assert.equal(list.total_count,1);
	const a=api("artifacts/"+list.artifacts[0].id),log=corpusApi("jobs/"+job.id+"/logs");
	const events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	checkEnvelopeUpload(original,job,list,a,events);
	const origin={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	evidence=await withBoundedCandidateArchive(a,saved,lane.maxMiB,dir=>inspect(dir,origin));
}else evidence=await inspect(saved,null);
await writeFile(dest,canonicalJson(evidence),{flag: "wx"});console.log(evidence.scope+": "+hash(evidence));
