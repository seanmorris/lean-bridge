/** @file Build four independent Dials releases, then exercise their CPAN archives in clean applications. */
import assert from "node:assert/strict";
import {copyFile,lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {dialsRoutes} from "./lib/candidate-dials.mjs";
import {perlCursorInputs,perlCursorTrees} from "./lib/candidate-perl-immediate.mjs";
import {inspectPerlCursorHandoff} from "./lib/candidate-perl-cursor-archives.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {installPerlCursorTrial} from "./lib/candidate-perl-worker-install.mjs";

const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length);
const cwd=await realpath(checkout),out=resolve(destination);process.chdir(cwd);
const inputs=await perlCursorInputs(cwd),{load,sources}=inputs,hash=v=>sha256(canonicalJson(v));
const templates={build: await readFile(join(cwd,"src/backends/perl/Build.pm")),header: await readFile(join(cwd,"src/backends/perl/sync-wire.h"))};
const clients={"consumer.pl": inputs.client,"observations.pl": inputs.boundary};
if(destination==="--preflight")
{
	console.log("Verified both CPAN Dials author trees, independently reviewed interface and public callers "+hash(sources));
}else
{
	assert.ok(relative(cwd,out).startsWith("../")&&relative(out,cwd).startsWith("../"));
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
	const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
	const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
	const commands=Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]));
	const tools={};for(const [c,cmd] of Object.entries(commands))tools[c]=sha256(await readFile(cmd));
	assert.equal(new Set(Object.values(tools)).size,perlProofConfigs.length);
	const env={...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands))};
	const control=join(out,"control"),trials=[],save=(p,x)=>writeFile(p,canonicalJson(x),{flag: "wx"});
	await mkdir(out);await mkdir(control);
	for(const pass of ["first","second"])
	{
		const facts={},installs={};
		for(const route of dialsRoutes)
		{
			const work=await mkdtemp(join(tmpdir(),"lb-cpan-dials-")),project=join(work,"author"),producer=join(work,"producer");
			const dir=join(out,pass,route),reviewed=route==="reviewed-ir";await mkdir(dir,{recursive: true});
			try
			{
				const cfg=await inputs.configure(project,route,reviewed?inputs.independentReview:undefined);
				assert.equal((await inspectLeanProject(project)).sourceTreeSha256,perlCursorTrees[route]);
				try
				{await buildCanonicalProject({projectRoot: project,outputRoot: producer,targets: ["cpan"],environment: env,cache: {policy: "off",directory: null}});}
				catch(e)
				{console.error([e.message,e.details?.stderr,e.details?.stdout].filter(Boolean).join("\n").slice(-6000));throw e;}
				await copyPackageSetHandoff(producer,dir);
				for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(producer,f),join(dir,f));
				await save(join(dir,"lean-bridge.exports.json"),cfg);
				if(reviewed)await copyFile(join(project,"dials.binding-ir.json"),join(dir,"dials.binding-ir.json"));
			}finally
			{await rm(work,{recursive: true});}
			await assert.rejects(lstat(work),{code: "ENOENT"});
			const {fact,components}=await inspectPerlCursorHandoff(dir,route,inputs,templates);
			facts[route]=fact;installs[route]=[];
			console.log(pass+"/"+route+" verified CPAN cursor handoff "+hash(fact));
			for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
			{
				const row=await installPerlCursorTrial({load,components,configuration,mode,command: commands[configuration],clients,report: join(control,pass,route,configuration,mode)});
				assert.equal(row.interpreter.executableSha256,tools[configuration]);installs[route].push(row);
				console.log([pass,route,configuration,mode].join("/")+" exercised cold and relocated CPAN cursors "+hash(row));
			}
		}
		trials.push({pass,facts,installs});
	}
	assert.deepEqual(trials[0].facts,trials[1].facts);
	const behavior=rows=>rows.map(({configuration,mode,interpreter,cold})=>{
		const {loaded,...observation}=cold.observation;
		return {configuration,mode,interpreter,modes: cold.modes,origins: Object.keys(loaded).sort(),observation};
	});
	const want=behavior(trials[0].installs["ordinary-source"]);
	for(const trial of trials)for(const route of dialsRoutes)assert.deepEqual(behavior(trial.installs[route]),want);
	const comparison={schemaVersion: 1,candidate: corpusCandidate,verifier,sources,tools,trials};
	await save(join(control,"comparison.json"),comparison);
	console.log("Verified CPAN Dials on both author routes and all four ABIs in both modes "+hash(comparison));
}
