/** @file Confirm real offline CPAN dependency resolution without needing Lean or an XS compiler. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import test from "node:test";
import {sha256} from "../src/capsule/node.mjs";
import {cpanMirrorEntries,cpanResolverOutcomes,resolveCpanComponent} from "../scripts/lib/successor-cpan-resolver.mjs";
import {runCopied} from "./helpers/copied-fixture-install.mjs";
import {checkCpanResolution,perlSuiteEvents} from "../scripts/lib/successor-perl-corpus.mjs";

test("stock cpanm resolves the hidden runtime from only a module name and the moved installation works",{
	skip: !existsSync("/usr/bin/cpanm")||!existsSync("/usr/share/perl5/App/cpanminus/script.pm")
},async()=>{
	const root=await mkdtemp(join(tmpdir(),"cpanm-control-")),archives=join(root,"archives"),packages=[],command="/usr/bin/perl",prefix=join(root,"prefix");
	try
	{
		await mkdir(archives);
		for(const [module,role] of [["LeanBridge::Runtime","runtime"],["LeanBridge::MirrorSample","component"]])
		{
			const runtimeVersion="0.0020298133383588841444704152346678862896388203073281956178580695884057661103124711";
			const name=module.replace("::","-"),version=role==="runtime"?runtimeVersion:"1.000",dist=name+"-"+version,dir=join(root,dist),pkg=module.split("::")[1],file="lib/LeanBridge/"+pkg+".pm";
			const requires=role==="component"?{"LeanBridge::Runtime": "== "+runtimeVersion}:{};
			await mkdir(join(dir,"lib/LeanBridge"),{recursive: true});
			await writeFile(join(dir,file),"package "+module+";\nour $VERSION = '"+version+"';\n"+(role==="runtime"?"sub value { 41 }":"use LeanBridge::Runtime; sub value { LeanBridge::Runtime::value()+1 }")+"\n1;\n");
			await writeFile(join(dir,"Makefile.PL"),"use ExtUtils::MakeMaker; "+(role==="component"?"use LeanBridge::Runtime; ":"")+"WriteMakefile(NAME=>'"+module+"', VERSION=>'"+version+"');\n");
			await writeFile(join(dir,"META.json"),JSON.stringify({name,version,abstract: "local resolver control",author: ["Test"],license: ["perl_5"],dynamic_config: true,release_status: "stable",generated_by: "test","meta-spec": {version: 2,url: "https://metacpan.org/pod/CPAN::Meta::Spec"},prereqs: {configure: {requires},runtime: {requires}}}));
			const path="archives/"+dist+".tar.gz";execFileSync("tar",["-czf",join(root,path),"-C",root,dist]);const bytes=await readFile(join(root,path));
			packages.push({name,role,version,ecosystem: "cpan",target: "cpan",artifacts: [{path,bytes: bytes.length,sha256: sha256(bytes)}],requires: role==="runtime"?[]:[{ecosystem: "cpan",name: "LeanBridge-Runtime",version: runtimeVersion}]});
		}
		const module="LeanBridge::MirrorSample",entries=cpanMirrorEntries(packages,module);
		assert.throws(()=>cpanMirrorEntries(packages.slice(1),module));
		const probe=await resolveCpanComponent({root,prefix,command,mode: "prebuilt-only",environment: {PATH: "/usr/bin:/bin"},packages,handoff: root,module,runCopied});
		assert.deepEqual(probe.requested,[module]);assert.deepEqual(probe.entries,entries);
		const logs=[probe.installer+"  /usr/bin/cpanm",probe.frontend+"  /usr/share/perl5/App/cpanminus/script.pm"];
		checkCpanResolution(probe,packages,module,logs);
		assert.throws(()=>checkCpanResolution({...probe,requested: ["LeanBridge::Runtime",module]},packages,module,logs));
		assert.throws(()=>checkCpanResolution({...probe,output: probe.output.replace("file://<offline-mirror>","https://wrong.invalid")},packages,module,logs));
		assert.throws(()=>checkCpanResolution({...probe,entries: [...probe.entries].reverse()},packages,module,logs));
		assert.throws(()=>checkCpanResolution(probe,packages,module,logs.slice(1)));
		assert.throws(()=>cpanResolverOutcomes(probe.output.replace("==> Found dependencies: LeanBridge::Runtime",""),entries));
		assert.throws(()=>cpanResolverOutcomes(probe.output.replace("2 distributions installed","1 distribution installed"),entries));
		const moved=join(root,"moved");await rename(prefix,moved);await rm(archives,{recursive: true});
		assert.equal((await runCopied(command,["-M"+module,"-e","print LeanBridge::MirrorSample::value()"],moved,{PERL5LIB: join(moved,"lib/perl5"),PATH: "/unavailable"})).stdout,"42");
	}
	finally
	{await rm(root,{recursive: true,force: true});}
});

test("the same Perl ABI label in a sibling suite cannot authenticate this suite's installs",()=>{
	const first="first CPAN builds started",second="second CPAN builds started",end="perl-collections checked: "+sha256("collection");
	const logs=[first,"wrong witness",second,"perl-callables checked: "+sha256("callables"),first,"right witness",second,end];
	assert.deepEqual(perlSuiteEvents(logs,"perl-collections",sha256("collection")),[first,"right witness",second]);
	assert.throws(()=>perlSuiteEvents([...logs,end],"perl-collections",sha256("collection")));
	assert.throws(()=>perlSuiteEvents(logs.filter(s=>s!=="second CPAN builds started"),"perl-collections",sha256("collection")));
	assert.throws(()=>perlSuiteEvents(logs,"perl-collections",sha256("callables")));
});
