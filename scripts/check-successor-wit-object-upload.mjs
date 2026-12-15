/** @file Independently repack the five hosted WIT handoffs, install them, and compare the real moved callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {runCleanStockApplication} from "./lib/stock-clean-exec.mjs";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {reprojectWitObject} from "./lib/candidate-wit-object-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {witObjectLane,witObjectUpload,repairedWitObjectLane} from "./lib/successor-wit-object-lane.mjs";
import {checkWitObjectRoots} from "./lib/repaired-wit-object-builds.mjs";
import {witObjectReportPositions} from "./lib/successor-wit-object-reports.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,output,saved,...extra]=args,lane=repair?repairedWitObjectLane:witObjectLane,mode=repair?"--repair":"--successor";assert.ok(output&&!extra.length);
const candidate=await realpath(checkout),repo=fileURLToPath(new URL("../",import.meta.url)),product=lane.artifactProduct;
const git=(cwd,...args)=>execFileSync("git",args,{cwd,maxBuffer: 8<<20});
const clean=()=>{assert.equal(git(candidate,"rev-parse","HEAD").toString().trim(),product);assert.equal(git(candidate,"status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,log,events}=singleSuccessorUpload(lane);
const pin={id: a.id,bytes: a.size_in_bytes,digest: a.digest};if(!repair)assert.deepEqual(pin,witObjectUpload);
for(const text of ["12 relocated executions recovered from typed callback refusal on the same registration and identified both equal-valued boxes.","Two standalone and four composed executions from relocated packages returned 42."])assert.equal(events.filter(e=>e===text).length,2);
const domain=["dotnet/host-domain.c","dotnet/host-domain.h","dotnet/host-frame.h","c/host-registry.h","c/host-registry.c"];
const hashes=Object.fromEntries(domain.map(n=>[n,sha256(git(candidate,"show",product+":src/backends/"+n))]));
const json=async f=>JSON.parse(await readFile(f)),suites={},roots=[];
const tools=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const t=await json(join(root,"toolchain.json")),files=["toolchain.json"];
	assert.deepEqual([t.candidate,t.verifier,t.run,t.attempt,t.sdk],[product,lane.verifier,String(lane.run),"1","515694e57d8b376f536280a7343a69b976e83d1ce6fb57bdb87c658b18b356d3"]);
	assert.match(t.lean,/4\.32\.2.*f3b06c705e6c85f5314019d5d3baab0fec5b580c/u);assert.match(t.libc,/^glibc 2\.\d+$/u);assert.match(t.node,/^v22\./u);assert.match(t.cc,/^\d+\.\d+\.\d+$/u);
	assert.equal(execFileSync(process.env.LEAN_BRIDGE_WASM_TOOLS??"wasm-tools",["--version"],{encoding: "utf8"}).trim(),t.wasmTools);
	for(const suite of ["exchange","meters"])
	{
		const first=join(root,suite,"first"),second=join(root,suite,"second"),author=await json(join(first,"author.json")),client=await json(join(first,"client.json")),archives={};
		const secondAuthor=await json(join(second,"author.json")),positions=await witObjectReportPositions(suite,author,secondAuthor,client,await json(join(second,"client.json")),mode);
		let captures;if(repair)
{
			captures=[];for(const round of ["first","second"])
{
				const key=join(suite,round,"build-captures.json"),b=await readFile(join(root,key)),v=JSON.parse(b);assert.equal(b.toString(),canonicalJson(v));
				assert.equal(events.filter(e=>e==="WIT object captures "+suite+" "+round+" "+sha256(b)).length,1);
				files.push(key);captures.push(v);
}
			roots.push(...checkWitObjectRoots(suite,captures,[author.rows,secondAuthor.rows]));
}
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
			runCleanStockApplication(process.execPath,[join(repo,probe),candidate,first,receipt,mode],{timeout: 480000,maxBuffer: 1<<20});
			const observed=await readFile(receipt);assert.deepEqual(observed,await readFile(join(first,"client.json")));
			suites[suite]={author,client,archives,positions,independent: sha256(observed),...repair?{captures}:{}};
		}
		finally
		{await rm(scratch,{recursive: true,force: true});}
	}
	assert.deepEqual((await nativeArtifactPaths(root)).sort(),files.sort());return t;
});clean();
const positions=[...new Set(Object.values(suites).flatMap(s=>s.positions))].sort();
const hosted={run: lane.run,job: lane.job,attempt: 1,...pin,log: sha256(log)};
if(repair)
{
	assert.equal(new Set(roots).size,20);assert.equal(positions.length,22);
	assert.equal(events.filter(e=>e==="Verified ten cache-off CLI builds across twenty separate author/output directories").length,1);
}
await writeFile(resolve(output),canonicalJson({scope: "exact-"+(repair?"repaired":"successor")+"-installed-wit-objects",product,verifier: lane.verifier,hosted,tools,suites,positions}),{flag: "wx"});
console.log(positions.length,"installed positions from five independently reproduced archives");
