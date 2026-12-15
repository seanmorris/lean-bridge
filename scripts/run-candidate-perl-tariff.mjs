/** @file Build both CPAN author routes twice; force both XS modes and move each installed application intact. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rename,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {tmpdir} from "node:os";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./lib/candidate-perl-proof.mjs";
import {verifiedPerlDistribution} from "./lib/candidate-perl-proof-install-check.mjs";
import {perlTariffClients,perlTariffModule,perlTariffSites,checkTariffRuntime,tariffOptions,tariffHash} from "./lib/candidate-perl-tariff.mjs";
import {checkPerlTariffBuilds,perlTariffControl} from "./lib/repaired-perl-tariff.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,destination,option,...extra]=process.argv.slice(2);assert.ok(checkout&&destination&&!extra.length&&[undefined,"--successor","--repair"].includes(option));
const repair=option==="--repair",successor=repair||option==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const out=resolve(destination),cwd=await realpath(checkout);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",candidate+":"+p);
const guard=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};guard();
const clients=perlTariffClients(get),client=clients["tariff-fields.pl"],load=f=>import(pathToFileURL(join(cwd,f)).href);
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {prepareStagedQuoteProject,checkStagedQuoteIdentities}=await load("tests/helpers/staged-quote-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");
const roles=["ordinary","reviewed"],save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});
const trees={ordinary: "17ac978ba3fc42921da838be3bf12921833a55d4acd040f9ddbb9df9b358b13b",reviewed: "c411bcc1be122abc6635358e36bed5f33aaa27193d9d4f3cc2f19e201aa4af71"};
const controlInput=repair?await perlTariffControl():null,captures=[];
/**
 * Select the Tariff project inputs for the requested author route.
 *
 * @param project - Source project for the selected author route.
 * @param route - Ordinary Lean source or reviewed binding route.
 */
async function source(project,route)
{
	await prepareStagedQuoteProject(project,route,"cpan",tariffOptions);
	const c=await readFile(join(project,"lean-bridge.exports.json")),owned=await readFile(join(project,"Owned.lean"));
	assert.deepEqual(JSON.parse(c).targets,{cpan: {module: perlTariffModule,version: "0.001"}});
	const review=route==="reviewed"?await readFile(join(project,"api.binding-ir.json")):null;
	if(review)perlTariffSites(JSON.parse(review));
	const tree=(await inspectLeanProject(project)).sourceTreeSha256;assert.equal(tree,trees[route]);
	const identity={tree,config: sha256(c),lean: sha256(owned),review: review?sha256(review):null};
	if(repair)assert.deepEqual(identity,controlInput.facts[route].identity);return identity;
}
if(destination==="--preflight")
{
	const s=await mkdtemp(join(tmpdir(),"perl-tariff-source-"));try
	{for(const r of roles)console.log(r,await source(join(s,r),r));}finally
	{await rm(s,{recursive: true});}process.exit(0);
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
const commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,join(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
const env={...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands))};
const control=join(out,"control");await mkdir(out);await mkdir(control);
const facts={},installs={};
for(const pass of ["first","second"])
{
	const trial=join(out,pass);await mkdir(trial);facts[pass]={};installs[pass]={};
	for(const route of roles)
	{
		const scratch=await mkdtemp(join(tmpdir(),"cpan-tariff-build-")),project=join(scratch,"author"),release=join(scratch,"release"),pack=join(trial,route);
		let receipt;
		try
		{
			const identity=await source(project,route);
			const options={projectRoot: project,outputRoot: release,targets: ["cpan"],environment: env,cache: {policy: "off",directory: null}};
			let built;try
			{built=await buildCanonicalProject(options);}
			catch(e)
			{console.error([e.message,e.details?.stdout,e.details?.stderr].filter(Boolean).join("\n").slice(-7000));throw e;}
			const handoff=await retainPackageSetEvidence(release,pack);receipt=handoff.receipt;
			assert.equal(receipt.source.treeSha256,identity.tree);
			const packages={},detail={};
			for(const p of receipt.packages)
			{
				assert.equal(p.target,"cpan");assert.equal(p.artifacts.length,1);
				const {archive,manifest}=await verifiedPerlDistribution(pack,p,perlTariffModule,(files,m)=>{
					if(p.role==="runtime")return;
					const parse=k=>JSON.parse(files.get(k+".json")),ir=parse("binding-ir"),model=parse("model");
					checkStagedQuoteIdentities(model,ir,receipt.profiles[0],route,tariffOptions);
					assert.deepEqual([model.sourceIdentity.sourceTreeSha256,model.sourceIdentity.exportConfigurationSha256,model.sourceIdentity.reviewedBindingIr?.sourceSha256??null],[identity.tree,identity.config,identity.review]);
					assert.deepEqual(parse("binding-manifest").owned,m.ownedValues);assert.equal(m.ownedValues.callbackArgumentIdentity,"canonical-while-live");
					assert.deepEqual(m.ownedValues.hostInputRecords,[{type: "lean:Owned.Tariff",input: "LeanBridge::TariffQuotes::TariffInput",fields: ["quote"],lifetime: "call"}]);
					Object.assign(detail,{sites: perlTariffSites(ir),ir: sha256(files.get("binding-ir.json")),model: sha256(files.get("model.json")),loader: m.files["lib/LeanBridge/TariffQuotes.pm"]});
				});
				packages[p.role]={archive,manifest: tariffHash(manifest)};
			}
			assert.deepEqual(Object.keys(packages).sort(),["component","runtime"]);
			facts[pass][route]={identity,receipt: handoff.receiptSha256,packages,detail};
			if(repair)
			{
				assert.deepEqual([built.project,built.output,built.targets],[project,release,options.targets]);
				const capture={pass,route,author: sha256(await realpath(built.project)),output: sha256(await realpath(built.output)),targets: built.targets,cache: options.cache,identity,receipt: handoff.receiptSha256,component: packages.component.archive,runtime: packages.runtime.archive};
				captures.push(capture);console.log("Tariff captured",pass,route,tariffHash(capture));
			}
		}finally
		{await rm(scratch,{recursive: true});}
		const results=[];
		for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
		{
			const command=commands[configuration],records=join(control,pass,route,configuration,mode);
			console.log(pass+"/"+route+" "+configuration+" "+mode);
			const row=await runVerifiedPerlInstall({load,configuration,command,mode,handoff: pack,packages: receipt.packages,caller: client,output: records,resolveComponent: successor?resolveCpanComponent:null},perlTariffModule,async({root,env: environment,runCopied,copiedCleanEnvironment,interpreter})=>{
				await writeFile(join(root,"host.pl"),clients["tariff-host-fields.pl"],{flag: "wx"});
				for(const [name,file] of [["incoming","tariff-incoming.pl"],["application","tariff-application.pl"]])
{
					await mkdir(join(root,name));await writeFile(join(root,name,"tariff-incoming.pl"),clients[file],{flag: "wx"});
					await writeFile(join(root,name,"observer.pl"),clients["tariff-incoming-observer.pl"],{flag: "wx"});
}
				const execute=async(dir,e)=>{
					const call=async path=>{const r=await runCopied(command,[path],dir,{...e,TARIFF_INSTALL: dir,LD_BIND_NOW: "1",LEAN_NUM_THREADS: "1"});assert.equal(r.stderr,"");return JSON.parse(r.stdout);};
					const x={fields: await call("consumer.pl"),host: await call("host.pl"),incoming: await call("incoming/observer.pl"),application: await call("application/observer.pl")};
					checkTariffRuntime(x,interpreter.identity);return x;
				};
				const cold=await execute(root,environment),moved=root+" relocated";await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
				const prefix=join(moved,"installed"),relocated=await execute(moved,{...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")});
				assert.deepEqual(cold,relocated);return {prefix,observation: {cold,relocated}};
			});
			const installation=JSON.parse(await readFile(join(records,"component-install.json")));
			assert.equal(row.cold.fields.installReceiptSha256,sha256(JSON.stringify(JSON.parse(canonicalJson(installation)))+"\n"));results.push(tariffHash(row));
		}
		installs[pass][route]=results;
	}
}
assert.deepEqual(facts.first,facts.second);assert.notEqual(facts.first.ordinary.identity.tree,facts.first.reviewed.identity.tree);
if(repair)checkPerlTariffBuilds(captures,facts);
guard();const c={candidate,verifier,clients: Object.fromEntries(Object.entries(clients).map(([n,b])=>[n,sha256(b)])),facts,installs,...repair?{captures}:{}};
await save(join(control,"comparison.json"),c);console.log("Verified two CPAN Tariff releases and all 32 installed applications: "+tariffHash(c));
