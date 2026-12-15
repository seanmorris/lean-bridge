/** @file Authenticate the original Gauge ZIP, reproject each package, and replay its installed PHP application. */
import assert from "node:assert/strict";
import {execFile} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {gaugeProfile,gaugeReview,reprojectZendGauge} from "./lib/candidate-zend-gauge-archive.mjs";
import {gaugeLane,gaugeUpload} from "./lib/candidate-zend-gauge-origin.mjs";

const [mode,checkout,phpHost,out,localOrZip,...extra]=process.argv.slice(2);
assert.ok(["--local","--hosted"].includes(mode) && checkout && phpHost && out && !extra.length);
const hosted=mode==="--hosted",destination=resolve(out),candidate=await realpath(checkout),host=await realpath(phpHost);
const input=localOrZip?await realpath(localOrZip):null;assert.ok(hosted || input);
const run=promisify(execFile),load=p=>import(pathToFileURL(join(candidate,p)));
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),corpusCandidate);assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
process.chdir(candidate);
const hash=v=>sha256(canonicalJson(v)),json=async p=>JSON.parse(await readFile(p));
const integrity="sha512-8mqAUqYugBMT6YR8RC/5K2juvm31zO+KPdWI1Aij6KqFroCoDYSq2tLWTuIpJKx6Nq8o6gnI2jq5yjo3tK62hw==";
const hostPin=async p=>{
	const lock=await json(p),pkg=lock.packages["node_modules/php-wasm"];
	assert.deepEqual([pkg.version,pkg.integrity],["0.1.0",integrity]);
};
await hostPin(join(host,"../.package-lock.json"));
const passes=["first","second"],routes=["ordinary","peer","reviewed"];
const rc=await json(new URL("../docs/evidence/candidate-226b7fe8/zend-gauge-local.json",import.meta.url));
const historical=JSON.parse(await git("show",corpusCandidate+":docs/evidence/php-wasm-host-record-20261126/reviewed.json"));
const reviewSource=historical.packages.find(p=>p.route==="reviewed").receipt;
const fixture=new URL("../tests/fixtures/candidate-zend-gauge/",import.meta.url);
const program=Object.fromEntries(await Promise.all(["consumer.php","installed.mjs","node.mjs"].map(async n=>[n,sha256(await readFile(new URL(n,fixture)))])));
const fixtureFromGit=async n=>(await run("git",["show",gaugeLane.verifier+":tests/fixtures/candidate-zend-gauge/"+n],{cwd: fileURLToPath(new URL("../",import.meta.url)),encoding: "buffer"})).stdout;
for(const [n,h] of Object.entries(program))assert.equal(sha256(await fixtureFromGit(n)),h);
let origin=null;
/**
 * Inspect the original release handoff and its recorded producer inputs.
 *
 * @param dir - Working directory for the selected host.
 */
async function inspect(dir)
{
	const comparison=await json(join(dir,"comparison.json"));
	assert.deepEqual([comparison.candidate,comparison.profile,comparison.historicalReview],[corpusCandidate,gaugeProfile,{receipt: reviewSource,sha256: gaugeReview}]);
	assert.deepEqual(Object.keys(comparison.trials).sort(),passes);
	assert.deepEqual(comparison.trials.first,comparison.trials.second);
	const files=["comparison.json"],outputs={};let tools=null;
	if(hosted)
	{
		await hostPin(join(dir,"interpreter-lock.json"));tools=await json(join(dir,"toolchain.json"));
		assert.deepEqual([tools.candidate,tools.verifier],[corpusCandidate,gaugeLane.verifier]);
		assert.match(tools.lean,/Lean .*4\.32\.2/u);assert.match(tools.node,/^v22\./u);
		assert.match(tools.emcc,/emcc.*[0-9]+\.[0-9]+/iu);assert.match(tools.browser,/Chrom(e|ium).*\d/u);assert.match(tools.composer,/Composer version 2\./u);
		files.push("interpreter-lock.json","toolchain.json");
	}
	for(const pass of passes)
	{
		const rows={},applications={};
		assert.deepEqual(Object.keys(comparison.trials[pass]).sort(),routes);
		for(const route of routes)
		{
			const base=join(dir,pass,route),rel=pass+"/"+route+"/",p=await reprojectZendGauge(base,route,load);
			// Toolchain or linker bytes can differ between runners. The mathematical interface,
			// original project and source route must not.
			assert.equal(p.tree,rc.trials.first[route].tree);
			const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(base,"package-set-receipt.json")});
			const claimed=comparison.trials[pass][route];
			assert.deepEqual([claimed.tree,claimed.receipt,claimed.archives],[p.tree,p.receipt,receipt.packages.map(a=>({role: a.role,sha256: p.archives[a.role]}))]);
			for(const n of ["package-set-receipt.json","package-set-receipt.json.sha256",...receipt.packages.flatMap(k=>k.artifacts.map(a=>a.path))])files.push(rel+n);
			rows[route]=p;
		}
		assert.notEqual(rows.ordinary.tree,rows.reviewed.tree);assert.notEqual(rows.ordinary.identity,rows.peer.identity);
		assert.deepEqual(rows.ordinary.site,rows.reviewed.site);assert.equal(rows.peer.site,null);
		assert.equal(new Set(routes.map(k=>rows[k].archives.runtime)).size,1);
		for(const route of ["ordinary","reviewed"])
		{
			const n=pass+"/"+route+"-client.json";files.push(n);
			const bytes=await readFile(join(dir,n)),report=JSON.parse(bytes);
			assert.equal(bytes.toString(),canonicalJson(report));assert.equal(sha256(bytes),comparison.trials[pass][route].installed);
			assert.deepEqual(report.clients,program);
			const scratch=await mkdtemp(join(tmpdir(),"zend-gauge-reinstall-"));
			try
			{
				const checked=join(scratch,"actual.json");
				const runner=fileURLToPath(new URL("run-candidate-zend-gauge.mjs",import.meta.url));
				await run(process.execPath,[runner,candidate,join(dir,pass,route),join(dir,pass,"peer"),route,host,checked],{timeout: 600000});
				assert.deepEqual(await readFile(checked),bytes,"independent relocated public application differs from producer report");
			}finally
			{await rm(scratch,{recursive: true,force: true});}
			applications[route]={clients: report.clients,runs: report.runs,install: report.install,report: sha256(bytes)};
		}
		outputs[pass]={rows,applications};
	}
	assert.deepEqual(outputs.first,outputs.second);
	assert.deepEqual(await nativeArtifactPaths(dir),files.sort());
	return {
		schemaVersion: 1
		, scope: hosted?"hosted-standalone-zend-gauge-fields":"local-standalone-zend-gauge-fields"
		, candidate: corpusCandidate
		, verifier: gaugeLane.verifier
		, comparison: hash(comparison)
		, profile: gaugeProfile
		, review: gaugeReview
		, origin
		, tools
		, independent: outputs.first};
}
let receipt;
if(hosted)
{
	const api=p=>JSON.parse(corpusApi(p)),g=gaugeLane,producer=api("runs/"+g.run),job=singleAttemptJob(api,producer);
	const listing=api("runs/"+g.run+"/artifacts?per_page=100");assert.equal(listing.total_count,1);
	const a=api("artifacts/"+listing.artifacts[0].id),log=corpusApi("jobs/"+job.id+"/logs");
	const events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
	gaugeUpload(producer,job,listing,a,events);
	origin={run: g.run,job: g.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
	receipt=await withBoundedCandidateArchive(a,input,g.maxMiB,inspect);
}else receipt=await inspect(input);
await writeFile(destination,canonicalJson(receipt),{flag: "wx"});
console.log(receipt.scope+": "+hash(receipt));
