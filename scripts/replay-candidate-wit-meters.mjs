/** @file Authenticate the terminal WIT producer, reproject the upload and run its original binaries independently. */
import assert from "node:assert/strict";
import {execFile,execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {promisify} from "node:util";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {meterLane as lane,meterOrigin,meterReports,reprojectMeters} from "./lib/candidate-wit-meters-replay.mjs";

const [checkout,output,saved,...extra]=process.argv.slice(2);
assert.ok(checkout && output && !extra.length);
const candidate=await realpath(checkout),out=resolve(output),repo=dirname(dirname(fileURLToPath(import.meta.url)));
const git=(cwd,...args)=>execFileSync("git",args,{cwd});
assert.equal(git(candidate,"rev-parse","HEAD").toString().trim(),corpusCandidate);
assert.equal(git(candidate,"status","--porcelain","--untracked-files=no").length,0);
for(const f of ["scripts/build-candidate-wit-meters.mjs","scripts/run-candidate-wit-meters.mjs","tests/fixtures/candidate-wit-meters/application.wat.in","tests/fixtures/candidate-wit-meters/public.binding-ir.json","docs/evidence/candidate-226b7fe8/wit-meters-local.json"])
	assert.deepEqual(await readFile(join(repo,f)),git(repo,"show",lane.verifier+":"+f));
const api=path=>JSON.parse(corpusApi(path)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
const list=api("runs/"+lane.run+"/artifacts?per_page=100");
assert.equal(list.total_count,1);
const upload=api("artifacts/"+list.artifacts[0].id),logs=corpusApi("jobs/"+lane.job+"/logs");
const events=logs.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
meterOrigin(run,job,list,upload,events);
const json=async path=>JSON.parse(await readFile(path,"utf8"));
const baseline=await json(join(repo,"docs/evidence/candidate-226b7fe8/wit-meters-local.json"));
const domainInputs=["dotnet/host-domain.c","dotnet/host-domain.h","dotnet/host-frame.h","c/host-registry.h","c/host-registry.c"];
const hashes=Object.fromEntries(domainInputs.map(n=>[n,sha256(git(candidate,"show",corpusCandidate+":src/backends/"+n))]));
const record=await withBoundedCandidateArchive(upload,saved,lane.maxMiB,async root=>{
	const first=join(root,"first"),author=await json(join(first,"author.json")),client=await json(join(first,"client.json"));
	const tools=await json(join(root,"toolchain.json"));
	assert.deepEqual([tools.run,tools.attempt,tools.candidate,tools.verifier,tools.sdk],[String(lane.run),"1",corpusCandidate,lane.verifier,baseline.toolchain.sdk]);
	assert.match(tools.lean,/4\.32\.2.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);
	assert.match(tools.wasmTools,/^wasm-tools 1\.245\.1 /u);assert.match(tools.cc,/^\d+\.\d+\.\d+$/u);
	assert.match(tools.libc,/^glibc 2\.\d+$/u);assert.match(tools.node,/^v22\./u);
	meterReports(author,await json(join(root,"second/author.json")),client,await json(join(root,"second/client.json")),baseline);
	const files=["toolchain.json","first/author.json","first/client.json","second/author.json","second/client.json"],routes={};
	for(const route of ["peer","ordinary","reviewed"])
	{
		const area=join(first,route);
		routes[route]=await reprojectMeters(area,route,author,hashes);
		assert.equal(routes[route].hostDomain,client.packages[route].hostDomain);
		assert.equal(routes[route].domainLibrary,routes.peer.domainLibrary);
		const receipt=await json(join(area,"package-set-receipt.json"));
		files.push(...["package-set-receipt.json","package-set-receipt.json.sha256",receipt.packages[0].artifacts[0].path].map(n=>"first/"+route+"/"+n));
		console.log(route+": reproduced original compressed archive "+routes[route].archive);
	}
	assert.deepEqual((await nativeArtifactPaths(root)).sort(),files.sort());
	const scratch=await mkdtemp(join(tmpdir(),"wit-meters-observe-"));
	try
	{
		const result=join(scratch,"observed.json");
		await promisify(execFile)(process.execPath,[join(repo,"scripts/run-candidate-wit-meters.mjs"),candidate,first,result],{timeout: 300000});
		assert.deepEqual(await readFile(result),await readFile(join(first,"client.json")));
		return {
			schemaVersion: 1
			, scope: "hosted-wit-guest-owned-record-fields"
			, candidate: corpusCandidate
			, verifier: lane.verifier
			, profile: client.profile
			, origin: {run: lane.run,job: lane.job,attempt: 1,upload: upload.id,digest: upload.digest,bytes: upload.size_in_bytes,log: sha256(logs)}
			, tools,author,routes,client
			, independent: {reprojectedArchives: 3,installedExecutions: 6,report: sha256(await readFile(result))}
		};
	}
	finally
	{
		await rm(scratch,{recursive: true,force: true});
	}
});
await writeFile(out,canonicalJson(record),{flag: "wx"});
console.log("Independent WIT object package replay: "+sha256(canonicalJson(record)));
