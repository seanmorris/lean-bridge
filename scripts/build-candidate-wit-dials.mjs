/** @file Build the frozen, immediate Dials cursor interface twice by each author route, without a shared build cache. */
import assert from "node:assert/strict";
import {relocatedBuildFacts} from "./lib/relocated-build-facts.mjs";
import {execFile} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {promisify} from "node:util";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {checkDialsProtocols,dialsSites,perlDialsReviewSha} from "./lib/candidate-dials.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,output,...options]=process.argv.slice(2);
assert.ok(checkout&&output&&options.length%2===0,"Expected clean checkout, absent output directory, optional --target and --revision");
const flags=new Map();
for(let i=0;i<options.length;i+=2)
{
	assert.ok(["--target","--revision"].includes(options[i])&&!flags.has(options[i]));flags.set(options[i],options[i+1]);
}
const revision=flags.get("--revision")??corpusCandidate,target=flags.get("--target")??"wit-wasi";
assert.match(revision,/^[a-f0-9]{40}$/u);assert.ok(["c","cpp","wit-wasi"].includes(target));
const candidate=await realpath(checkout),dest=resolve(output),run=promisify(execFile);
const git=async(...args)=>(await run("git",args,{cwd: candidate})).stdout;
assert.equal((await git("rev-parse","HEAD")).trim(),revision);assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
const load=p=>import(pathToFileURL(join(candidate,p))),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const base="tests/fixtures/native-immediate-cursor/",files={};
for(const n of ["Dials.lean","lakefile.toml","lean-toolchain","lean-bridge.exports.json"])files[n]=await git("show","HEAD:"+base+n);
// Use the Dials declarations from the independently archived review, never this run's ordinary build.
const raw=await readFile(new URL("../tests/fixtures/candidate-perl-immediate/Dials.binding-ir.json",import.meta.url));
assert.equal(sha256(raw),perlDialsReviewSha);const api=JSON.parse(raw);
api.declarations=api.declarations.filter(d=>d.source.declaration.startsWith("Dials."));
api.errors=api.errors.filter(e=>e.id!=="error:Step.TicketPulls.tickets");api.types=api.types.filter(t=>t.id!=="lean:TicketPulls.Ticket");
assert.ok(!JSON.stringify(api).includes("TicketPulls"));checkDialsProtocols(dialsSites(api,target));
const repair=revision===workshopPackageProduct,preflight=output==="--preflight",review=canonicalJson(api),rows={},captures={};
let control,inspect;
if(repair)
{
	const raw=await readFile(new URL("../docs/evidence/successor-c601940/systems-iterators.json",import.meta.url));
	assert.equal(sha256(raw),"e43445d191f51d87bfb29c6e3add36c6698a1e3797c96bfa985071bc1ecd8151");control=JSON.parse(raw);
	inspect=(await load("src/analyze/lean-project.mjs")).inspectLeanProject;
	const caller=target==="wit-wasi"?"wit-sync-io/cursor.c":"native-immediate-cursor/consumer."+target;
	const b=await readFile(new URL("../tests/fixtures/"+caller,import.meta.url));assert.equal(sha256(b),control.installations.find(r=>r.target===target).caller);
	assert.deepEqual(b,await readFile(join(candidate,"tests/fixtures",caller)));
}
if(preflight)assert.ok(repair);else await mkdir(dest);
for(const pass of preflight?["first"]:["first","second"])for(const route of ["ordinary","reviewed"])
{
	const scratch=await mkdtemp(join(tmpdir(),"dials-build-")),src=join(scratch,"author"),built=join(scratch,"release");
	try
	{
		await mkdir(src);const cfg=JSON.parse(files["lean-bridge.exports.json"]);cfg.targets={[target]: {name: "dials",version: "1.0.0"}};
		for(const [n,data] of Object.entries(files))if(n!=="lean-bridge.exports.json")await writeFile(join(src,n),data,{flag: "wx"});
		if(route==="reviewed")
		{
			delete cfg.exports;await writeFile(join(src,"dials.binding-ir.json"),review,{flag: "wx"});
		}
		await writeFile(join(src,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		const baseline=control?.installations.find(r=>r.target===target&&r.route===route);
		if(repair)assert.equal((await inspect(src)).sourceTreeSha256,baseline.tree);
		if(preflight)continue;
		const call=await run(process.execPath,[join(candidate,"scripts/lean-bridge.mjs"),"build","--project",src,"--target",target,"--output",built,"--no-cache","--progress","none","--json"],{cwd: candidate,timeout: 600000,maxBuffer: 4<<20});
		const evidence=join(dest,pass,route);await mkdir(join(dest,pass),{recursive: true});
		const {receipt,receiptSha256}=await retainPackageSetEvidence(built,evidence),[pkg]=receipt.packages,[a]=pkg.artifacts;
		assert.deepEqual([receipt.packages.length,pkg.name,pkg.target,pkg.profile,pkg.requires,pkg.runtimeDelivery,pkg.artifacts.length,a.path],
			[1,"dials",target,"native-"+(target==="wit-wasi"?"wit":target)+"-io-v1",[],"embedded",1,"archives/dials-1.0.0-"+target+".tar.gz"]);
		const ir=JSON.parse(await readFile(join(built,"binding-ir.json")));checkDialsProtocols(dialsSites(ir,target));
		(rows[pass]??={})[route]={archive: a.sha256,receipt: receiptSha256,tree: receipt.source.treeSha256,binding: receipt.profiles[0].bindingIrSha256};
		if(repair)
		{
			const c=JSON.parse(call.stdout);
			assert.deepEqual([c.command,c.status,c.exitCode,c.project,c.selection.targets,c.cache,c.result.output,c.result.targets],
				["build","ok",0,src,[target],{policy: "off",directory: null},built,[target]]);
			const r=rows[pass][route];assert.deepEqual([r.tree,r.binding],[baseline.tree,baseline.binding]);
			(captures[pass]??={})[route]={...r
				, package: a
				, author: sha256(src)
				, output: sha256(built)
				, config: sha256(canonicalJson(cfg))
				, review: route==="reviewed"?sha256(review):null
				, cache: c.cache,cli: sha256(call.stdout),runtime: pkg.runtimeIdentity};
		}
		console.log(pass+" "+route+": "+a.sha256);
	}
	finally
	{await rm(scratch,{recursive: true,force: true});}
}
if(preflight)
{console.log(target,"verified both iterator author trees and the public caller; no builds claimed");process.exit(0);}
assert.deepEqual(rows.first,rows.second);
assert.notEqual(rows.first.ordinary.tree,rows.first.reviewed.tree);assert.notEqual(rows.first.ordinary.archive,rows.first.reviewed.archive);
assert.equal(await git("status","--porcelain","--untracked-files=no"),"");
if(repair)
{
	const all=Object.values(captures).flatMap(Object.values);assert.equal(new Set(all.flatMap(v=>[v.author,v.output])).size,8);
	for(const route of ["ordinary","reviewed"])
	{const stable=capture=>{const {cli,...facts}=relocatedBuildFacts(capture);assert.match(cli,/^[a-f0-9]{64}$/u);return facts;};assert.deepEqual(stable(captures.first[route]),stable(captures.second[route]));}
}
await writeFile(join(dest,"author.json"),canonicalJson({candidate: revision,source: Object.fromEntries(Object.entries(files).map(([n,d])=>[n,sha256(d)])),reviewSource: perlDialsReviewSha,review: sha256(review),rows,...repair?{captures}:{}}),{flag: "wx"});
