/** @file Exercise refusals on already built packages. This downstream job never builds a Lean release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkFinVendor,openPortableRelease} from "./lib/candidate-language-fin-archives.mjs";
import {runLanguageFinClient} from "./lib/candidate-language-fin-clients.mjs";
import {checkPortableRecursiveResult,portableRecursiveContract,recursivePortableHosts} from "./lib/candidate-portable-recursive.mjs";
import {aliasControlOutput,checkRustAliasRefusals} from "./lib/candidate-portable-alias-controls.mjs";
import {portableRecursiveVerifier} from "./lib/candidate-portable-recursive-replay.mjs";

const [checkout,route,dest,...other]=process.argv.slice(2);assert.ok(checkout && ["ordinary","reviewed"].includes(route) && dest && !other.length);
const cwd=await realpath(checkout),load=p=>import(pathToFileURL(join(cwd,p)).href),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const origin=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),raw=await readFile(new URL("portable-recursive.json",origin)),parent=JSON.parse(raw),ledger=JSON.parse(await readFile(new URL("ledger.json",origin)));
assert.equal(raw.toString(),canonicalJson(parent));assert.equal(sha256(raw),ledger.portableRecursive.sha256);
const h=parent.hosted;assert.deepEqual([parent.scope,parent.verifier,parent.candidate,h.run,h.job,h.attempt],["installed-portable-recursive",portableRecursiveVerifier,corpusCandidate,48183459269,147892225748,1]);
const from=parent.routes.find(r=>r.route===route),pin=h.uploads[route],api=p=>JSON.parse(corpusApi(p)),clients={};
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
for(const [host,[ext]] of Object.entries(recursivePortableHosts))
{
	const base="tests/fixtures/structured-callable-consumers/"+host,source=git("show",corpusCandidate+":"+base+"-recursive."+ext);
	const support=host==="rust"?{}:{[host+"-values."+ext]: git("show",corpusCandidate+":"+base+"-values."+ext)};
	assert.equal(sha256(source),from.rows[host].source);assert.deepEqual(Object.fromEntries(Object.entries(support).map(([n,b])=>[n,sha256(b)])),from.rows[host].support);
	const bounds=await readFile(new URL("./fixtures/candidate-portable-alias/controls."+ext,import.meta.url));clients[host]={source,bounds,support};
}
if(dest==="--preflight")
{console.log(route,"parent",sha256(raw),"original upload",pin.id);process.exit(0);}
assert.equal(await realpath("."),cwd);const output=resolve(dest);await mkdir(output);
const a=api("artifacts/"+pin.id);assert.deepEqual([a.id,a.size_in_bytes,a.digest],[pin.id,pin.bytes,pin.digest]);
assert.deepEqual([a.name,a.workflow_run.id,a.workflow_run.head_sha,a.expired],["candidate-portable-recursive-"+route+"-"+corpusCandidate+"-"+portableRecursiveVerifier,h.run,portableRecursiveVerifier,false]);
const keys=["LEAN_BRIDGE_RUBY","LEAN_BRIDGE_GEM","LEAN_BRIDGE_RUSTC","LEAN_BRIDGE_CARGO"],env=Object.fromEntries(keys.map(k=>[k,process.env[k]]));assert.ok(Object.values(env).every(Boolean));
const floors=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS),version=bin=>execFileSync(bin,["--version"],{encoding: "utf8"}).trim();
const tools={python: floors.map(version),ruby: version(env.LEAN_BRIDGE_RUBY),rustc: version(env.LEAN_BRIDGE_RUSTC),cargo: version(env.LEAN_BRIDGE_CARGO)};assert.deepEqual(tools,from.tools);
const runs={},unavailable=[];
await withBoundedCandidateArchive(a,null,205,async root=>{
	const handoff=join(root,"handoff"),{receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	assert.equal(result.receiptSha256,from.receipt);const mb=await readFile(join(root,"model.json"));assert.equal(sha256(mb),from.model);assert.deepEqual(portableRecursiveContract(JSON.parse(mb).bindingIr),from.contract);
	const c=await readFile(join(root,"comparison.json"));assert.equal(sha256(c),from.comparison);const depsRoot=join(root,"vendor"),depsRecord=JSON.parse(await readFile(join(depsRoot,"dependencies.json")));assert.equal(depsRecord.archive,"rust-dependencies.tar.gz");
	const deps={record: depsRecord,path: join(depsRoot,depsRecord.archive)},wheelRoot=await mkdtemp(join(tmpdir(),"alias-offline-wheel-"));
	try
	{
		process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS=wheelRoot;
		for(const [profile,[,target]] of Object.entries(recursivePortableHosts))try
		{
			const pkg=receipt.packages.find(p=>p.target===target),row=from.rows[profile];assert.equal(pkg.artifacts[0].sha256,row.archive);
			const o=await openPortableRelease(handoff,pkg,"structured-api","lean_structured","lean-bridge-ordinary-python-package");assert.equal(o.inner,row.inner);assert.deepEqual(o.members.get(o.base+"component/model.json"),mb);
			if(profile==="rust")assert.deepEqual(await checkFinVendor(depsRoot,o.lock),row.vendor);
			if(profile==="python" && o.members.get(o.distribution+".dist-info/METADATA").toString().includes("Requires-Dist: typing_extensions"))
			{
				const d="typing_extensions-4.16.0-py3-none-any.whl";await mkdir(join(wheelRoot,"4.16.0"));await copyFile(join(root,d),join(wheelRoot,"4.16.0",d));
			}
			const {source,bounds,support}=clients[profile];
			const policy={module: "lean_structured",resolvePython: true,parseResult: out=>checkPortableRecursiveResult(profile,out),support,boundary: aliasControlOutput(profile),success: "recursive-rust-ok",checks: 2349,checkInstalledRust: checkRustAliasRefusals};
			const run=python=>runLanguageFinClient({load,profile,pkg,source,bounds,deps,env,handoff,python,policy});
			if(profile==="python")
{const versions=[];for(const bin of floors)versions.push(await run(bin));runs.python=versions;}
			else runs[profile]=await run();console.log(route,profile,"alias controls",sha256(canonicalJson(runs[profile])));
		}
		catch(error)
{delete runs[profile];unavailable.push(profile);console.error(route,profile,error);}
	}
	finally
{delete process.env.LEAN_BRIDGE_PYTHON_TYPING_WHEELS;await rm(wheelRoot,{recursive: true});}
});
clean();const report={schemaVersion: 1,candidate: corpusCandidate,verifier,route,parent: sha256(raw),originalUpload: pin,archiveSet: from.receipt,contract: from.contract,tools,runs,unavailable};
const bytes=canonicalJson(report);await writeFile(join(output,"controls.json"),bytes,{flag: "wx"});console.log(route,"portable alias report",sha256(bytes));if(unavailable.length)process.exitCode=1;
