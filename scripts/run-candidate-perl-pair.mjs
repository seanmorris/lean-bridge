/** @file Build both Gauge author routes and their independent Inspector, then use only the three exact installed distributions. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {perlPairHistory,perlPairReview,perlPairTrees,stagePerlPairProject} from "./lib/candidate-perl-pair-project.mjs";
import {inspectPerlPairHandoff} from "./lib/candidate-perl-pair-archives.mjs";
import {installPerlPairTrial} from "./lib/candidate-perl-worker-install.mjs";

const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);
const cwd=await realpath(checkout),out=resolve(destination);process.chdir(cwd);
const hash=v=>sha256(canonicalJson(v)),git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)));
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const sources={},get=p=>{const b=git("show",corpusCandidate+":"+p);sources[p]=sha256(b);if(!p.startsWith("docs/evidence/"))assert.deepEqual(b,readFileSync(join(cwd,p)));return b;};
const local=f=>readFileSync(new URL("../tests/fixtures/candidate-perl-pair/"+f,import.meta.url));
const review=perlPairReview(local("Gauge.binding-ir.json")),history=perlPairHistory(get),clients={"installed-origin.pl": local("installed-origin.pl")};
for(const f of ["installed.pl","failures.pl"])clients[f]=get("tests/fixtures/perl-host-record/"+f);
sources["verifier:installed-origin.pl"]=sha256(clients["installed-origin.pl"]);sources["verifier:Gauge.binding-ir.json"]=hash(review);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),routes=["ordinary-source","reviewed-ir","peer"],primary=routes.slice(0,2);
/**
 * Check the selected source or reviewed binding before packaging.
 *
 * @param root - Root directory for this isolated replay.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
async function author(root,route)
{
	await stagePerlPairProject(root,route,get,route==="reviewed-ir"?review:undefined);
	assert.equal((await inspectLeanProject(root)).sourceTreeSha256,perlPairTrees[route]);
}
const save=(path,v)=>writeFile(path,canonicalJson(v),{flag: "wx"});
if(destination==="--preflight")
{
	const s=await mkdtemp(join(tmpdir(),"lb-pair-inputs-"));
	try
	{for(const r of routes)await author(join(s,r),r);console.log("Verified all three independent CPAN author trees and the original applications",hash(sources));}
	finally
	{await rm(s,{recursive: true});}
}else
{
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
	const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
	const commands=Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]));
	const tools={};for(const [c,cmd] of Object.entries(commands))tools[c]=sha256(await readFile(cmd));
	const env={...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands))};
	await mkdir(out);const control=join(out,"control");await mkdir(control);const trials=[];
	for(const pass of ["first","second"])
	{
		const s=await mkdtemp(join(tmpdir(),"lb-pair-producer-")),folder=join(out,pass),reports=join(control,pass);
		await mkdir(folder);await mkdir(reports);
		try
		{
			const packs={},facts={},installs={};
			for(const route of routes)
			{
				const project=join(s,"author"),producer=join(s,"producer"),handoff=join(folder,route);
				await author(project,route);
				try
				{await buildCanonicalProject({projectRoot: project,outputRoot: producer,targets: ["cpan"],environment: env});}
				catch(e)
				{console.error([e.message,e.details?.stderr,e.details?.stdout].filter(Boolean).join("\n").slice(-6000));throw e;}
				await copyPackageSetHandoff(producer,handoff);
				for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(producer,f),join(handoff,f));
				// The next route cannot read the previous build, and no consumer can use its source or staging tree.
				for(const d of [project,producer])
				{await rm(d,{recursive: true});await assert.rejects(lstat(d),{code: "ENOENT"});}
				const {fact,manifests,loader}=await inspectPerlPairHandoff(handoff,route,load,get);facts[route]=fact;packs[route]={};
				for(const role of ["component","runtime"])
				{
					const p=fact.packs[role];packs[route][role]={archive: join(handoff,p.artifact.path),sha: p.archive,manifest: manifests[role],loader: role==="component"?loader:undefined};
				}
				console.log(pass+"/"+route+" verified CPAN pair handoff "+hash(fact));
			}
			assert.equal(new Set(routes.map(r=>facts[r].packs.component.archive)).size,3);
			for(const r of primary)
			{
				assert.deepEqual(facts[r].packs.runtime,facts.peer.packs.runtime);installs[r]=[];
				const components={Runtime: packs[r].runtime,Gauge: packs[r].component,Inspector: packs.peer.component};
				for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
				{
					const row=await installPerlPairTrial({load,configuration,command: commands[configuration],mode,components,clients,report: join(reports,r,configuration,mode)});
					assert.equal(row.interpreter.executableSha256,tools[configuration]);installs[r].push(row);
					console.log([pass,r,configuration,mode].join("/")+" CPAN pair callers passed before and after relocation "+hash(row));
				}
			}
			trials.push({pass,facts,installs});guard();
		}finally
		{await rm(s,{recursive: true});}
	}
	assert.deepEqual(trials[0].facts,trials[1].facts);
	for(const r of primary)
	{
		const behavior=rows=>rows.map(t=>({configuration: t.configuration,mode: t.mode,interpreter: t.interpreter,app: t.cold.map(({client,order,output,source})=>({client,order,output,source}))}));
		assert.deepEqual(behavior(trials[0].installs[r]),behavior(trials[1].installs[r]));
	}
	const comparison={schemaVersion: 1,candidate: corpusCandidate,verifier,sources,tools,history,trials};
	await save(join(control,"comparison.json"),comparison);console.log("Verified both CPAN host field builds and original callers "+hash(comparison));
}
