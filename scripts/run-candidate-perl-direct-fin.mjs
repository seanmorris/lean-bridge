/** @file Exercise both release builds with all four pinned interpreters, prebuilt XS and XS-only fallback. */
import assert from "node:assert/strict";
import {lstat,readFile,rename,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {perlProofConfigs,perlProofModes,runVerifiedPerlInstall} from "./lib/candidate-perl-proof.mjs";
import {perlFinSettings,perlFinHosts,perlFinSources,repairedPerlFinSources,perlFinTrees,perlFinBoundary,perlFinOutput,perlDirectFinInputs,perlDirectFinObserved,perlFinArchives} from "./lib/candidate-perl-direct-fin.mjs";
import {portableFinOutput} from "./lib/candidate-direct-fin-portable.mjs";
import {adaptSubtypeCaller,checkSubtypeDeclaration,checkSubtypePair,configureSubtype,directSite,subtypePins} from "./lib/candidate-direct-subtype.mjs";
import {perlSubtypeHosts,perlSubtypeSettings,perlSubtypePins,perlSubtypeInputs,perlSubtypeObserved} from "./lib/candidate-perl-direct-subtype.mjs";
import {capturePacketBuild} from "./lib/repaired-perl-packet-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,dest,suite,...extra]=process.argv.slice(2);assert.ok(checkout&&dest&&!extra.length);
const subtype=suite==="direct-subtype",direct=suite==="direct-fin";
const sig=suite&&!subtype&&!direct?await import("./lib/candidate-perl-signatures.mjs"):null,s=sig?.perlSignatureSpec(suite);
const mode=process.env.LEAN_BRIDGE_REPAIRED_PERL_SIGNATURES??"0";assert.ok(["0","1"].includes(mode));const repair=mode==="1";
if(repair)assert.ok(s||direct,"Select direct-fin, defaults, dependent or specializations for the repaired CPAN producer");
const inputs=subtype?await perlSubtypeInputs(checkout):s?await sig.perlSignatureInputs(checkout,suite,repair?workshopPackageProduct:undefined):direct?await perlDirectFinInputs(checkout,repair):null;
const observed=subtype?(h,c)=>perlSubtypeObserved(h,c,inputs,c.route):s?(profile,c)=>sig.perlSignatureObserved(suite,inputs,profile,c):perlDirectFinObserved;
let commands;
const environment=async(base,load)=>{
	const {checkedRecordPerlExecutables}=await load("tests/helpers/checked-record-perl-install.mjs");assert.ok(process.env.GITHUB_WORKSPACE);
	commands=checkedRecordPerlExecutables(JSON.stringify(Object.fromEntries(perlProofConfigs.map(c=>[c,resolve(process.env.GITHUB_WORKSPACE,".toolchains/perl",c,"bin/perl")]))));
	return {...base,LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands)),LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]};
};
const run=async({profile,load,packages,records,handoff,source,bounds,route})=>{
	if(subtype)
	{source=adaptSubtypeCaller(source,route);bounds=adaptSubtypeCaller(bounds,route);}
	const archives=perlFinArchives(packages),installs=[];
	for(const configuration of perlProofConfigs)for(const mode of perlProofModes)
	{
		console.log("Installed "+(suite??"Fin")+": "+configuration+" "+mode);const command=commands[configuration];
		const row=await runVerifiedPerlInstall({load,configuration,command,mode,handoff,packages,caller: source,output: join(records,configuration,mode)},subtype?perlSubtypeSettings.cpan.module:s?.module??"LeanBridge::NativeFin",async({root,env,runCopied,copiedCleanEnvironment})=>{
			await writeFile(join(root,"bounds.pl"),bounds,{flag: "wx"});
			const execute=async(d,e)=>{
				assert.deepEqual(await readFile(join(d,"consumer.pl")),source);assert.deepEqual(await readFile(join(d,"bounds.pl")),bounds);
				const outputs=[];for(const f of ["consumer.pl","bounds.pl"])
{const r=await runCopied(command,[f],d,e);assert.equal(r.stderr,"");outputs.push(r.stdout);}
				if(subtype)checkSubtypePair(outputs.map(v=>[v,v]));else assert.deepEqual(outputs,s?[s.original,s.boundary]:[perlFinOutput,portableFinOutput]);return outputs;
			};
			const cold=await execute(root,env),moved=root+"-relocated",prefix=join(moved,"installed");
			await rename(root,moved);await assert.rejects(lstat(root),{code: "ENOENT"});
			const relocated=await execute(moved,{...copiedCleanEnvironment,PERL5LIB: join(prefix,"lib/perl5")});
			await assert.rejects(lstat(root),{code: "ENOENT"});return {prefix,observation: {cold,relocated,checks: subtype?4119:s?.checks??2024,probe: s||subtype?sha256(bounds):perlFinBoundary}};
		});installs.push(row);
	}
	const client={component: archives.component.sha256,runtime: archives.runtime.sha256,installs,...subtype?{route}:{}};observed(profile,client);return client;
};
const tools=async()=>({executables: Object.fromEntries(await Promise.all(Object.entries(commands).map(async([c,path])=>[c,sha256(await readFile(path))])))});
const author=s?await import("./lib/candidate-composer-signatures.mjs"):null;
const roots=new Set(),captureSignature=async(...args)=>{
	const c=await capturePacketBuild(...args);for(const id of [c.author,c.output])
	{assert.ok(!roots.has(id),"reused CPAN author or build root");roots.add(id);}return c;
};
const lane=subtype?{
	name: "CPAN",kind: "direct Subtype",settings: perlSubtypeSettings
	, ...perlSubtypePins
	, reviewSha: subtypePins.review
	, inputs: async()=>inputs
	, configure: configureSubtype
	, checkDeclarations: checkSubtypeDeclaration
	, checkModel: m=>{const e=m.exports.filter(x=>x.name==="StructuralSubtypes.scalar");assert.equal(e.length,1);assert.deepEqual(e[0].refinements,directSite);return directSite;}}
	:s?{name: "CPAN "+suite,kind: "signature",settings: s.settings
		, ...sig.perlSignaturePins[suite]
		, ...repair?{product: workshopPackageProduct,captureBuild: captureSignature,sources: sig.repairedPerlSignatureHashes[suite]}:{}
		, inputs: async()=>inputs
		, configure: (_cwd,root,route)=>inputs.configure(root,route)
		, checkDeclarations: ir=>author.composerDeclarations(suite,ir)
		, checkModel: (...args)=>author.composerModel(suite,...args)
		, retainSecond: !repair}
		:{
			name: "Perl"
			, settings: perlFinSettings
			, trees: perlFinTrees
			, sources: repair?repairedPerlFinSources:perlFinSources
			, inputs: direct?async()=>inputs:perlDirectFinInputs
			,
			...repair?{product: workshopPackageProduct,captureBuild: captureSignature}:{}};
await runDirectFinHosts(checkout,dest,{...lane,hosts: subtype?perlSubtypeHosts:perlFinHosts,archives: perlFinArchives,environment,tools,run,observed});
if(repair&&dest!=="--preflight")assert.equal(roots.size,8);
