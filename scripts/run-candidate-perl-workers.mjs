/** @file Publish ordinary, reviewed and independent peer packages from the frozen candidate. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {perlWorkerInputs,inspectPerlWorkerPackage} from "./lib/candidate-perl-worker-contract.mjs";
import {checkPerlWorkerDeps,stagePerlWorkerDeps} from "./lib/candidate-perl-worker-deps.mjs";
import {installPerlWorkerTrial} from "./lib/candidate-perl-worker-install.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {capturePerlWorkerBuild,checkPerlWorkerBuilds,perlWorkerFrozenReview} from "./lib/repaired-perl-worker-builds.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const [checkout,destination,...rest]=args;assert.ok(checkout&&destination&&!rest.length);
const product=repair?workshopPackageProduct:corpusCandidate;
const out=resolve(destination),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),get=f=>git("show",product+":"+f),load=f=>import(pathToFileURL(join(cwd,f)));
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const {clients,inputs}=perlWorkerInputs(get);for(const [f,h] of Object.entries(inputs))assert.equal(sha256(await readFile(f)),h,f);
const {preparePerlWorkerProject}=await load("tests/helpers/perl-worker-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const save=(f,x)=>writeFile(f,canonicalJson(x),{flag: "wx"}),hash=x=>sha256(canonicalJson(x)),modes=["ordinary","peer","reviewed"];
/**
 * Check the selected source or reviewed binding before packaging.
 *
 * @param dir - Working directory for the selected host.
 * @param route - Ordinary Lean source or reviewed binding route.
 * @param review - Reviewed binding input.
 */
async function author(dir,route,review)
{
	const cfg=await preparePerlWorkerProject(dir,route==="peer");await copyFile(join(cwd,"LICENSE"),join(dir,"LICENSE"));
	if(route==="reviewed")
	{delete cfg.exports;await save(join(dir,"public.binding-ir.json"),review);await writeFile(join(dir,"lean-bridge.exports.json"),canonicalJson(cfg));}
	return (await inspectLeanProject(dir)).sourceTreeSha256;
}
let frozen;
if(repair)
{
	execFileSync(process.execPath,[fileURLToPath(new URL("./check-repaired-perl-worker-inputs.mjs",import.meta.url)),cwd],{stdio: "inherit"});
	const b=await readFile(new URL("../docs/evidence/package-repair-f3376a0/perl-worker-review.json",import.meta.url));assert.equal(sha256(b),perlWorkerFrozenReview);frozen=JSON.parse(b);
}
if(destination==="--preflight")
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-perl-worker-source-"));try
	{
		const ordinary=await author(join(scratch,"ordinary"),"ordinary"),peer=await author(join(scratch,"peer"),"peer");assert.notEqual(ordinary,peer);
		console.log("Verified frozen CPAN worker clients and two author inputs",ordinary,peer);
	}finally
	{await rm(scratch,{recursive: true});}
}else
{
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
	const commands=Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]));
	const state=await mkdtemp(join(tmpdir(),"lb-perl-worker-scheduler-"));try
	{
		const {library,pins}=await stagePerlWorkerDeps(join(state,"distributions")),tools={};
		for(const [c,command] of Object.entries(commands))tools[c]={binary: sha256(await readFile(command)),modules: await checkPerlWorkerDeps(command,library)};
		const env={...process.env,PERL5LIB: library,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands))};
		await mkdir(out);const control=join(out,"control");await mkdir(control);const trials=[],captures=[];
		for(const pass of ["first","second"])
		{
			const scratch=await mkdtemp(join(tmpdir(),"lb-perl-worker-publish-")),trial=join(out,pass),reports=join(control,pass);await mkdir(trial);await mkdir(reports);
			console.log("Starting "+pass+" clean CPAN worker packages and all four interpreter configurations");
			try
			{
				const packages={},facts={},installs={},builds=[];let review=frozen;
				for(const route of modes)
				{
					const dir=join(scratch,"author-"+route),producer=join(scratch,"producer-"+route),pack=join(trial,route),tree=await author(dir,route,review);
					try
					{const options={projectRoot: dir,outputRoot: producer,targets: ["cpan"],environment: env};
						if(repair)builds.push(await capturePerlWorkerBuild(buildCanonicalProject,options,route));else await buildCanonicalProject(options);}
					catch(err)
					{console.error([err.message,err.details?.stderr,err.details?.stdout].filter(Boolean).join("\n").slice(-5000));throw err;}
					await copyPackageSetHandoff(producer,pack);
					for(const file of ["host-export-evidence.json","binding-ir.json"])await copyFile(join(producer,file),join(pack,file));
					const {fact,manifests,loader}=await inspectPerlWorkerPackage(pack,route,load,get);assert.equal(fact.tree,tree);
					if(route==="ordinary"&&!repair)review=JSON.parse(await readFile(join(pack,"binding-ir.json")));if(route!=="peer")assert.equal(fact.review,hash(review));
					facts[route]=fact;packages[route]={};
					for(const k of ["component","runtime"])
					{const a=fact.packs[k];packages[route][k]={archive: join(pack,a.artifact.path),sha: a.archive,manifest: manifests[k],loader: k==="component"?loader:undefined,packageRoot: join(producer,"packages",k)};}
					if(repair)
					{await rm(producer,{recursive: true});await assert.rejects(lstat(producer),{code: "ENOENT"});}
					await rm(dir,{recursive: true});await assert.rejects(lstat(dir),{code: "ENOENT"});console.log(pass+"/"+route+" verified CPAN worker release "+hash(fact));
				}
				assert.equal(new Set(modes.map(r=>facts[r].receipt)).size,3);assert.equal(new Set(modes.map(r=>facts[r].packs.component.archive)).size,3);
				for(const route of modes)
				{assert.deepEqual(facts[route].packs.runtime,facts.ordinary.packs.runtime);assert.deepEqual(facts[route].ledger,facts.ordinary.ledger);}
				for(const route of ["ordinary","reviewed"])
				{
					installs[route]=[];const components={Runtime: packages[route].runtime,Workshop: packages[route].component,Peer: packages.peer.component};
					for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
					{
						const row=await installPerlWorkerTrial({load,configuration,command: commands[configuration],mode,library,components,clients,report: join(reports,route,configuration,mode),archiveOnly: repair});
						assert.equal(row.interpreter.executableSha256,tools[configuration].binary);installs[route].push(row);
						console.log(pass+"/"+route+"/"+configuration+"/"+mode+" CPAN worker callers passed before and after relocation "+hash(row));
					}
				}
				trials.push({pass,facts,installs});if(repair)
				{captures.push({pass,builds});console.log("CPAN worker "+pass+" compiler calls "+hash(builds));}guard();
			}finally
			{await rm(scratch,{recursive: true,force: true});}
		}
		assert.deepEqual(trials[0].facts,trials[1].facts);
		for(const route of ["ordinary","reviewed"])for(let i=0;i<8;i++)
		{
			const a=trials[0].installs[route][i],b=trials[1].installs[route][i];assert.deepEqual([a.interpreter,a.cold,a.relocated],[b.interpreter,b.cold,b.relocated]);
		}
		if(repair)checkPerlWorkerBuilds(captures,trials);
		const c={schemaVersion: 1,candidate: product,verifier,inputs,dependencies: pins,tools,trials,...repair?{captures}:{}};await save(join(control,"comparison.json"),c);
		console.log("Verified all CPAN worker installations "+hash(c));
	}finally
	{await rm(state,{recursive: true,force: true});}
}
