/** @file Independently repack the five hosted WIT handoffs, install them, and compare the real moved callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {reprojectWitObject} from "./lib/candidate-wit-object-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {witObjectLane as lane,witObjectUpload as pin} from "./lib/successor-wit-object-lane.mjs";
import {witObjectReportPositions} from "./lib/successor-wit-object-reports.mjs";

const [checkout,output,saved,...extra]=process.argv.slice(2);assert.ok(output&&!extra.length);
const candidate=await realpath(checkout),repo=fileURLToPath(new URL("../",import.meta.url)),product=lane.artifactProduct;
const git=(cwd,...args)=>execFileSync("git",args,{cwd,maxBuffer: 8<<20});
const clean=()=>{assert.equal(git(candidate,"rev-parse","HEAD").toString().trim(),product);assert.equal(git(candidate,"status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,log,events}=singleSuccessorUpload(lane);
assert.deepEqual([a.id,a.size_in_bytes,a.digest],[pin.id,pin.bytes,pin.digest]);
for(const text of ["12 relocated executions recovered from typed callback refusal on the same registration and identified both equal-valued boxes.","Two standalone and four composed executions from relocated packages returned 42."])assert.equal(events.filter(e=>e===text).length,2);
const domain=["dotnet/host-domain.c","dotnet/host-domain.h","dotnet/host-frame.h","c/host-registry.h","c/host-registry.c"];
const hashes=Object.fromEntries(domain.map(n=>[n,sha256(git(candidate,"show",product+":src/backends/"+n))]));
const json=async f=>JSON.parse(await readFile(f)),suites={};
const tools=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const t=await json(join(root,"toolchain.json")),files=["toolchain.json"];
	assert.deepEqual([t.candidate,t.verifier,t.run,t.attempt,t.sdk],[product,lane.verifier,String(lane.run),"1","515694e57d8b376f536280a7343a69b976e83d1ce6fb57bdb87c658b18b356d3"]);
	assert.match(t.lean,/4\.32\.2.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);assert.match(t.libc,/^glibc 2\.\d+$/u);assert.match(t.node,/^v22\./u);assert.match(t.cc,/^\d+\.\d+\.\d+$/u);
	assert.equal(execFileSync(process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",["--version"],{encoding: "utf8"}).trim(),t.wasmTools);
	for(const suite of ["exchange","meters"])
	{
		const first=join(root,suite,"first"),second=join(root,suite,"second"),author=await json(join(first,"author.json")),client=await json(join(first,"client.json")),archives={};
		const positions=await witObjectReportPositions(suite,author,await json(join(second,"author.json")),client,await json(join(second,"client.json")),"--successor");
		for(const pass of ["first","second"])for(const file of ["author.json","client.json"])files.push([suite,pass,file].join("/"));
		for(const route of Object.keys(author.rows))
		{
			const area=join(first,route),receipt=await json(join(area,"package-set-receipt.json")),p=client.packages[route];
			const archive=await reprojectWitObject(suite,area,route,author,hashes);archives[route]=archive;
			assert.deepEqual([archive.archive,archive.receipt],[p.archive,p.receipt]);
			if(suite==="exchange")assert.equal(archive.members,1+p.verifiedMembers);else assert.equal(archive.hostDomain,p.hostDomain);
			for(const f of ["package-set-receipt.json","package-set-receipt.json.sha256",receipt.packages[0].artifacts[0].path])files.push([suite,"first",route,f].join("/"));
		}
		for(const name of ["runtime","hostDomain","domainLibrary"])assert.equal(new Set(Object.values(archives).map(r=>r[name])).size,1);
		const scratch=await mkdtemp(join(tmpdir(),"successor-wit-probe-"));
		try
		{
			const probe="scripts/run-candidate-wit-"+suite+".mjs",receipt=join(scratch,"observed.json");
			assert.deepEqual(await readFile(join(repo,probe)),git(repo,"show",lane.verifier+":"+probe));
			execFileSync(process.execPath,[join(repo,probe),candidate,first,receipt,"--successor"],{timeout: 480000});
			const observed=await readFile(receipt);assert.deepEqual(observed,await readFile(join(first,"client.json")));
			suites[suite]={author,client,archives,positions,independent: sha256(observed)};
		}
		finally
		{await rm(scratch,{recursive: true,force: true});}
	}
	assert.deepEqual((await nativeArtifactPaths(root)).sort(),files.sort());return t;
});clean();
const positions=[...new Set(Object.values(suites).flatMap(s=>s.positions))].sort();
const hosted={run: lane.run,job: lane.job,attempt: 1,...pin,log: sha256(log)};
await writeFile(resolve(output),canonicalJson({scope: "exact-successor-installed-wit-objects",product,verifier: lane.verifier,hosted,tools,suites,positions}),{flag: "wx"});
console.log(positions.length,"installed positions from five independently reproduced archives");
