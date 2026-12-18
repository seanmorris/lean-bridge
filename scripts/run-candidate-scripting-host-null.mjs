/** @file Produce one nullable release set per route and exercise all supported scripting interpreter floors. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {installedNullPositions} from "./lib/candidate-npm-contracts.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {runScriptingNullLanguage,runScriptingNullPerl} from "./lib/candidate-scripting-null-clients.mjs";
import {scriptingNullAuthor,scriptingPositions,scriptingRoutes,scriptingTargets} from "./lib/candidate-scripting-null-author.mjs";
import {checkScriptingNullInputs,checkScriptingNullBuildRoots} from "./lib/repaired-scripting-null-inputs.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [checkout,destination,toolchains,...rest]=successor?args.slice(1):args;assert.ok(checkout && destination && (toolchains || destination==="--preflight") && !rest.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {load,inputs,review,reviewSha,callers,semantic,configure}=await scriptingNullAuthor(cwd,p=>git("show",candidate+":"+p));
const trees={},trial=await mkdtemp(join(tmpdir(),"lb-scripting-null-preflight-"));
try
{for(const route of scriptingRoutes) trees[route]=(await configure(join(trial,route),route)).tree;}
finally
{await rm(trial,{recursive: true});}
assert.notEqual(trees.ordinary,trees.reviewed);
if(repair)checkScriptingNullInputs(inputs,trees,reviewSha);
if(destination==="--preflight")
{console.log("Pinned scripting HostNull fixture, route trees and review:",trees,reviewSha);process.exit(0);}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);
const output=resolve(destination),bins=await realpath(toolchains);await mkdir(output);
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs");
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
const commands=Object.fromEntries(perlProofConfigs.map(config=>[config,join(bins,config,"bin/perl")]));
const env={...nativeFixtureEnvironment(["perl","python","ruby"]),LEAN_BRIDGE_PERLS: JSON.stringify(Object.values(commands)),LEAN_BRIDGE_CORPUS_PERL: commands[perlProofConfigs[0]]};
const pythons=JSON.parse(process.env.LEAN_BRIDGE_COLLECTION_PYTHONS);assert.equal(pythons.length,2);
const version=(cmd,args)=>execFileSync(cmd,args,{encoding: "utf8"}).trim(),tools={python: pythons.map(cmd=>version(cmd,["-c","import platform; print(platform.python_version())"])),ruby: version(env.LEAN_BRIDGE_RUBY,["-e","print RUBY_DESCRIPTION"]),perl: []};
assert.deepEqual(tools.python,["3.11.18","3.12.16"]);assert.match(tools.ruby,/^ruby 3\.3\.12 /u);
for(const config of perlProofConfigs) tools.perl.push(await probeCheckedRecordPerl(config,commands[config],output));
assert.equal(new Set(tools.perl.map(t=>t.executableSha256)).size,4);
const save=(dir,n,o)=>writeFile(join(dir,n),canonicalJson(o),{flag: "wx"}),owner=semantic(review),all=[],roots={};
for(const route of scriptingRoutes)
{
	const dir=join(output,route),handoff=join(dir,"handoff");await mkdir(dir);let receipt;const builds=[];
	roots[route]=[];
	for(const pass of ["first","second"])
	{
		const scratch=await mkdtemp(join(tmpdir(),"lb-scripting-null-build-")),project=join(scratch,"author"),release=join(scratch,"release");
		try
		{
			const {tree,cfg}=await configure(project,route);assert.equal(tree,trees[route]);
			const cache={policy: "off",directory: null};
			const compiled=await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: Object.keys(scriptingTargets),environment: env,cache}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			if(repair)
			{
				const where={pass,author: sha256(await realpath(project)),release: sha256(await realpath(release)),cache};roots[route].push(where);
				console.log(route+" "+pass+" independent scripting build "+sha256(canonicalJson(where)));
			}
			const raw=await readFile(join(release,"native/component/model.json")),m=JSON.parse(raw);
			assert.deepEqual(installedNullPositions(m.bindingIr),scriptingPositions);assert.equal(semantic(m.bindingIr),owner);
			assert.equal(m.bindingIrSha256,compiled.bindingIrSha256);assert.equal(m.sourceIdentity.sourceTreeSha256,tree);
			assert.equal(m.sourceIdentity.reviewedBindingIr?.source??null,route==="reviewed"?canonicalJson(review):null);
			const checked=await readVerifiedPackageSetReceipt({receiptPath: join(release,"package-set-receipt.json")});receipt=checked.receipt;
			assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.target+":"+p.role).sort(),["cpan:component","cpan:runtime","pypi:component","rubygems:component"]);
			const artifacts=receipt.packages.flatMap(p=>p.artifacts);assert.equal(artifacts.length,4);
			const b={tree,model: sha256(raw),binding: m.bindingIrSha256,semantic: owner,receipt: checked.result.receiptSha256,artifacts};
			if(pass==="first")
			{
				assert.equal((await retainPackageSetEvidence(release,handoff)).receiptSha256,b.receipt);
				await writeFile(join(dir,"model.json"),raw,{flag: "wx"});await save(dir,"lean-bridge.exports.json",cfg);
				if(route==="reviewed") await save(dir,"reviewed.binding-ir.json",review);
			}
			else assert.deepEqual(b,builds[0]);
			builds.push(b);console.log(route+" "+pass+" verified scripting nullable archives "+b.receipt);
		}
		finally
		{await rm(scratch,{recursive: true});}
		await assert.rejects(lstat(scratch),{code: "ENOENT"});clean();
	}
	const runs={python: [],ruby: null,perl: []},pkg=t=>receipt.packages.find(p=>p.target===t);
	for(const [i,command] of pythons.entries()) runs.python.push(await runScriptingNullLanguage({load,profile: "python",command,version: tools.python[i],handoff,pkg: pkg("pypi"),caller: callers.python,named: successor}));
	runs.ruby=await runScriptingNullLanguage({load,profile: "ruby",command: env.LEAN_BRIDGE_RUBY,gemCommand: env.LEAN_BRIDGE_GEM,version: tools.ruby,handoff,pkg: pkg("rubygems"),caller: callers.ruby,named: successor});
	for(const configuration of perlProofConfigs) for(const mode of perlProofModes)
	{
		const r=await runScriptingNullPerl({load,configuration,command: commands[configuration],mode,handoff,packages: receipt.packages.filter(p=>p.target==="cpan"),caller: callers.perl,output: join(dir,"installs",configuration,mode),resolveComponent: successor?resolveCpanComponent:null});runs.perl.push(r);
		console.log(route+" "+configuration+" "+mode+" installed and relocated "+sha256(canonicalJson(r)));
	}
	const compare={schemaVersion: 1,candidate,verifier,route,inputs,reviewSha,tools,builds,runs,...repair?{roots: roots[route]}:{}};await save(dir,"comparison.json",compare);
	console.log(route+" verified scripting HostNull "+sha256(canonicalJson(compare)));all.push(builds[0]);clean();
}
assert.notEqual(all[0].receipt,all[1].receipt);assert.notEqual(all[0].binding,all[1].binding);
if(repair)checkScriptingNullBuildRoots(roots);
