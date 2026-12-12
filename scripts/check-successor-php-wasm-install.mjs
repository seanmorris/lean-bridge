/** @file Run original PHP-Wasm callers from an offline, relocated component-only installation. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkPhpWasmBuild} from "./lib/candidate-php-wasm-build.mjs";
import {installedSuiteUpload} from "./lib/candidate-suite-replay.mjs";
import {successorPhpWasmOrigin,successorPhpWasmBuildEvents} from "./lib/successor-php-wasm-origin.mjs";
import {corpusPhpEngine,runCorpusPhpInstall} from "./lib/successor-php-wasm-install.mjs";

const [mode,slug,checkout,upstream,out,saved,...extra]=process.argv.slice(2),control=mode==="--frozen-control";
assert.ok((control||mode==="--successor")&&out&&!extra.length,"Expected --successor|--frozen-control SUITE CHECKOUT PHP-WASM-0.1.0.tgz NEW_RECEIPT [ORIGINAL_ZIP]");
const suite="php-wasm-"+slug,lane=successorPhpWasmOrigin(suite,48931390576,150494256904);
const cwd=await realpath(checkout),enginePath=await realpath(upstream),output=resolve(out),original=saved&&await realpath(saved);
const product=control?corpusCandidate:lane.artifactProduct,git=(...args)=>execFileSync("git",args,{cwd}),blob=p=>git("show",product+":"+p);
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);clean();process.chdir(cwd);
const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers",n+".mjs")));
const controls={aliases: ["zend-packet-aliases","9ec492337a69ca82ffe3f2b4c37e3e3e0ab5c5a70a3ae67dc6ef47c1ea26409b"],callables: ["php-wasm-callables","1db557119189fe80fe796a10a160c73505641e1f83e3f21ff62074ded48583cc"]};
let a,verifier,run,job,expectedComparison,events;
if(control)
{
	assert.ok(Object.hasOwn(controls,slug));const [name,h]=controls[slug];
	const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/"+name+".json",import.meta.url));assert.equal(sha256(raw),h);
	const r=JSON.parse(raw);assert.deepEqual([r.candidate,r.suite],[product,suite]);
	verifier=r.verifier;run=r.hosted.run??r.run;job=r.hosted.job??r.job;expectedComparison=r.comparison;
	a=JSON.parse(corpusApi("artifacts/"+r.hosted.upload));
	assert.deepEqual([a.id,a.digest,a.size_in_bytes,a.workflow_run.id,a.workflow_run.head_sha,a.expired],[r.hosted.upload,r.hosted.digest,r.hosted.bytes,run,verifier,false]);
}
else
{
	const u=installedSuiteUpload(lane,suite);a=u.a;verifier=lane.verifier;run=lane.run;job=lane.job;events=successorPhpWasmBuildEvents(u.events);
}
const engine=await corpusPhpEngine(enginePath);
const result=await withBoundedCandidateArchive(a,original,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),comparison=sha256(raw);
	assert.equal(raw.toString(),canonicalJson(c));
	assert.deepEqual(c,{candidate: product,verifier,suite,test: sha256(blob("tests/"+suite+".test.mjs")),rows: c.rows});
	if(control)assert.equal(comparison,expectedComparison);
	else assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+comparison]);
	const routes={},reports={};
	for(const pass of ["first","second"])
	{
		const base=join(root,pass),raw=await readFile(join(base,"report.json"));reports[pass]=sha256(raw);
		assert.deepEqual(await checkPhpWasmBuild(base,suite),c.rows);
		for(const row of JSON.parse(raw).reports)
		{
			const id=row.path,rec=await runCorpusPhpInstall(slug,join(base,id),row,engine,blob,helper);
			if(pass==="first")routes[id]=rec;else assert.deepEqual(rec,routes[id]);
			console.log(suite,pass,id,"component-only calls matched");
		}
	}
	assert.deepEqual(Object.keys(routes).sort(),["ordinary-source","reviewed-ir"]);
	return {comparison,reports,routes};
});
clean();await writeFile(output,canonicalJson({scope: control?"control-only-frozen-php-install":"successor-component-only-php-wasm-install",product,verifier,suite,hosted: {run,job,attempt: 1,upload: a.id,digest: a.digest,bytes: a.size_in_bytes},engine: engine.integrity,node: process.version,...result}),{flag: "wx"});
