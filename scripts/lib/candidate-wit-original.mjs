/** @file Independently replay an authenticated original WIT object distribution on a second host. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {nativeArtifactPaths} from "../../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {singleAttemptJob} from "./candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./candidate-bounded-archive.mjs";
import {corpusApi} from "./candidate-corpus-upload.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {reprojectWitObject} from "./candidate-wit-object-archive.mjs";

/**
 * Check exact producer inputs, reconstruct every archive, then run the relocated public commands.
 *
 * @param config - Verifier-owned profile, origin, caller and artifact controls.
 * @param args - Candidate checkout, absent receipt destination and optional original ZIP path.
 */
export async function replayWitOriginal(config,args)
{
	const {lane}=config;
	const [checkout,output,saved,...extra]=args;
	assert.ok(checkout && output && !extra.length);
	const candidate=await realpath(checkout),out=resolve(output),repo=dirname(dirname(dirname(fileURLToPath(import.meta.url))));
	const git=(cwd,...args)=>execFileSync("git",args,{cwd});
	assert.equal(git(candidate,"rev-parse","HEAD").toString().trim(),corpusCandidate);
	assert.equal(git(candidate,"status","--porcelain","--untracked-files=no").length,0);
	// The legacy upload ran the scripts at lane.verifier, not today's product selector.
	// Replay the exact client blob below; keep its interface fixtures and helpers pinned.
	for(const f of [...config.files,".github/workflows/"+lane.workflow,"docs/evidence/candidate-226b7fe8/"+lane.only+"-local.json"])
		assert.deepEqual(await readFile(join(repo,f)),git(repo,"show",lane.verifier+":"+f));
	const originalClient=git(repo,"show",lane.verifier+":scripts/run-candidate-"+lane.only+".mjs");
	const api=path=>JSON.parse(corpusApi(path)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
	const list=api("runs/"+lane.run+"/artifacts?per_page=100");
	assert.equal(list.total_count,1);
	const upload=api("artifacts/"+list.artifacts[0].id),logs=corpusApi("jobs/"+lane.job+"/logs");
	const events=logs.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
	config.origin(run,job,list,upload,events);
	const json=async path=>JSON.parse(await readFile(path,"utf8"));
	const baseline=await json(join(repo,"docs/evidence/candidate-226b7fe8/"+lane.only+"-local.json"));
	const domainInputs=["dotnet/host-domain.c","dotnet/host-domain.h","dotnet/host-frame.h","c/host-registry.h","c/host-registry.c"];
	const hashes=Object.fromEntries(domainInputs.map(n=>[n,sha256(git(candidate,"show",corpusCandidate+":src/backends/"+n))]));
	const record=await withBoundedCandidateArchive(upload,saved,lane.maxMiB,async root=>{
		const first=join(root,"first"),author=await json(join(first,"author.json")),client=await json(join(first,"client.json"));
		const tools=await json(join(root,"toolchain.json"));
		assert.deepEqual([tools.run,tools.attempt,tools.candidate,tools.verifier,tools.sdk],[String(lane.run),"1",corpusCandidate,lane.verifier,baseline.toolchain.sdk]);
		assert.match(tools.lean,/4\.32\.2.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);
		assert.match(tools.wasmTools,/^wasm-tools 1\.245\.1 /u);assert.match(tools.cc,/^\d+\.\d+\.\d+$/u);
		assert.match(tools.libc,/^glibc 2\.\d+$/u);assert.match(tools.node,/^v22\./u);
		config.reports(author,await json(join(root,"second/author.json")),client,await json(join(root,"second/client.json")),baseline);
		const files=["toolchain.json","first/author.json","first/client.json","second/author.json","second/client.json"],routes={};
		for(const route of config.routes)
		{
			const area=join(first,route);
			routes[route]=await reprojectWitObject(config.suite,area,route,author,hashes);
			if(config.suite==="meters")assert.equal(routes[route].hostDomain,client.packages[route].hostDomain);
			assert.equal(routes[route].hostDomain,routes[config.routes[0]].hostDomain);
			assert.equal(routes[route].domainLibrary,routes[config.routes[0]].domainLibrary);
			const receipt=await json(join(area,"package-set-receipt.json"));
			files.push(...["package-set-receipt.json","package-set-receipt.json.sha256",receipt.packages[0].artifacts[0].path].map(n=>"first/"+route+"/"+n));
			console.log(route+": reproduced original compressed archive "+routes[route].archive);
		}
		assert.deepEqual((await nativeArtifactPaths(root)).sort(),files.sort());
		const scratch=await mkdtemp(join(tmpdir(),lane.only+"-observe-"));
		try
		{
			const result=join(scratch,"observed.json");
			// stdin ESM resolves ./lib and ../tests from scripts/, just like the original entry point.
			execFileSync(process.execPath,["--input-type=module","-",candidate,first,result],{cwd: join(repo,"scripts"),input: originalClient,timeout: 300000});
			assert.deepEqual(await readFile(result),await readFile(join(first,"client.json")));
			return {
				schemaVersion: 1
				, scope: config.scope
				, candidate: corpusCandidate
				, verifier: lane.verifier
				, profile: client.profile
				, origin: {run: lane.run,job: lane.job,attempt: 1,upload: upload.id,digest: upload.digest,bytes: upload.size_in_bytes,log: sha256(logs)}
				, tools,author,routes,client
				, independent: {reprojectedArchives: config.routes.length,installedExecutions: config.executions,report: sha256(await readFile(result))}
			};
		}
		finally
		{
			await rm(scratch,{recursive: true,force: true});
		}
	});
	await writeFile(out,canonicalJson(record),{flag: "wx"});
	console.log("Independent WIT object package replay: "+sha256(canonicalJson(record)));
}
