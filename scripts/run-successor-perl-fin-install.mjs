/** @file Reinstall the exact Fin releases by module name; neither the application nor the verifier compiles Lean. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {perlFinConsumer} from "./lib/candidate-perl-fin-consumer.mjs";
import {resolveCpanComponent} from "./lib/successor-cpan-resolver.mjs";
import {fetchFinZip,resolvedFinBatch,withPerlFinParent} from "./lib/successor-perl-fin-install.mjs";

const args=process.argv.slice(2),verify=args[0]==="--verify-original";
if(args[0]==="--fetch-original")
{assert.equal(args.length,2);await fetchFinZip(args[1]);process.exit(0);}
assert.ok(verify?args.length<=2:args.length===3||args.length===4,"Expected --verify-original [ZIP] or PRODUCT_CHECKOUT PERL_ROOT NEW_OUTPUT [ZIP]");
await withPerlFinParent(verify?args[1]:args[3],async(p,pairs)=>{
	if(verify)
{console.log("Authenticated",p.reportSha,"for both Fin releases and all 32 original installs");return;}
	const cwd=await realpath(args[0]),bins=await realpath(args[1]),out=resolve(args[2]);
	const git=(...cmd)=>execFileSync("git",cmd,{cwd,encoding: "utf8"}).trim();
	assert.equal(git("rev-parse","HEAD"),p.product);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
	const loadCandidate=f=>import(pathToFileURL(join(cwd,f))),{probeCheckedRecordPerl}=await loadCandidate("tests/helpers/checked-record-perl-install.mjs");
	await mkdir(out);const root=join(out,"installs");await mkdir(root);
	const tools={},events=[];
	for(const file of ["/usr/bin/cpanm","/usr/share/perl5/App/cpanminus/script.pm"])events.push(sha256(await readFile(file))+"  "+file);
	for(const abi of perlProofConfigs)
	{
		const bin=await realpath(join(bins,abi,"bin/perl")),interpreter=await probeCheckedRecordPerl(abi,bin,out);
		assert.deepEqual(interpreter.identity,p.report.producer.interpreters[abi].identity);tools[abi]={bin,interpreter};
		events.push("perl-interpreter "+abi+" "+interpreter.executableSha256);
	}
	for(const e of events)console.log(e);
	for(const route of ["ordinary","reviewed"])for(const abi of perlProofConfigs)for(const mode of perlProofModes)
	{
		const {bin,interpreter}=tools[abi],ref=p.report.producer.passes.first[route];
		await perlFinConsumer(pairs[route].handoff,ref,bin,interpreter,mode,join(root,route,abi,mode),{loadCandidate,resolveComponent: resolveCpanComponent});
		console.log("Resolved Fin",route,abi,mode);
	}
	const summary=canonicalJson(await resolvedFinBatch(p,pairs,root,events));
	await writeFile(join(out,"comparison.json"),summary,{flag: "wx"});console.log("Component-only Fin receipt "+sha256(summary));
	assert.equal(git("status","--porcelain","--untracked-files=no"),"");
});
