/** @file Check valid host results and callback registration only. Never admits Fin cells. VO #1224 records the separate failed bound check. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,readFile,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,isAbsolute,join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview,optionReplyContract} from "./lib/candidate-fin-option-replies.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";

const [configuration,command,...extra]=process.argv.slice(2);
assert.ok(perlProofConfigs.includes(configuration)&&isAbsolute(command)&&extra.length===0,"usage: CONFIGURATION ABSOLUTE_PERL (run from frozen candidate checkout)");
const cwd=await realpath("."),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const load=p=>import(pathToFileURL(join(cwd,p)));
const {buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {copyPackageSetHandoff}=await load("tests/helpers/package-set.mjs");
const {readVerifiedPackageSetReceipt}=await load("src/release/package-set-receipt.mjs");
const {installCpanArchive}=await load("src/release/cpan-install.mjs");
const {copiedCleanEnvironment,runCopied}=await load("tests/helpers/copied-fixture-install.mjs");
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
const trees={ordinary: "5beeb1f41957d301ee51267e2d9cce0adb4896d8e8c7c7f814f4f4d721afc786",reviewed: "aa586bb8bd5188812ed726e68defb787729dfc5a2a578fb3cda2a0f85acb3eb9"};
const files=git("ls-tree","-r","--name-only","HEAD","--",optionRepliesFixture).toString().trim().split("\n");
assert.deepEqual(files.map(p=>basename(p)),["FinReplies.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"]);
const client="valid.pl";
const review=optionRepliesReview();assert.equal(sha256(canonicalJson(review)),"db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9");
const temp=await mkdtemp(join(tmpdir(),"lb-perl-option-fin-"));
try
{
	const interpreter=await probeCheckedRecordPerl(configuration,command,temp);
	for(const [route,tree] of Object.entries(trees))
	{
		const author=join(temp,route),built=join(temp,route+"-built"),handoff=join(temp,route+"-handoff");
		await mkdir(author);
		for(const file of files)await writeFile(join(author,basename(file)),git("show","HEAD:"+file),{flag: "wx"});
		const cfg={...optionRepliesConfig(route),targets: {cpan: {module: "LeanBridge::FinReplies",version: "0.001"}}};
		await writeFile(join(author,"lean-bridge.exports.json"),canonicalJson(cfg));
		if(route==="reviewed")await writeFile(join(author,"api.binding-ir.json"),canonicalJson(review));
		assert.equal((await inspectLeanProject(author)).sourceTreeSha256,tree);
		await buildCanonicalProject({projectRoot: author,outputRoot: built,targets: ["cpan"],environment: {...process.env,LEAN_BRIDGE_PERLS: JSON.stringify([command])},cache: {policy: "off",directory: null}});
		const ir=JSON.parse(await readFile(join(built,"native/component/binding-ir.json")));
		assert.deepEqual(optionReplyContract(ir),optionReplyContract(review));
		await copyPackageSetHandoff(built,handoff);
		const {receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
		assert.equal(receipt.source.treeSha256,tree);assert.deepEqual(receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
		await rm(built,{recursive: true});await rm(author,{recursive: true});
		for(const mode of perlProofModes)
		{
			const work=await mkdtemp(join(temp,"consumer-")),app=join(work,"app"),prefix=join(app,"prefix"),tools=join(work,"tools");
			await mkdir(app);await mkdir(tools);
			const cmds=["make","tar","gzip","sh","cp","mv","rm","chmod","mkdir","touch","true"];
			if(mode==="build-xs")cmds.push("cc","gcc","x86_64-linux-gnu-gcc","as","ld");
			for(const t of cmds)await symlink("/usr/bin/"+t,join(tools,t));
			const installation={...copiedCleanEnvironment,PATH: tools,MAKEFLAGS: "-j1",...mode==="build-xs"?{CC: "/usr/bin/cc",LD: "/usr/bin/cc"}:{}};
			for(const role of ["runtime","component"])
			{
				const pkg=receipt.packages.find(p=>p.role===role);
				assert.equal(pkg.target,"cpan");assert.equal(pkg.artifacts.length,1);
				const [a]=pkg.artifacts;assert.equal(a.path,"archives/"+pkg.name+"-"+pkg.version+".tar.gz");
				const archive=join(handoff,a.path);assert.equal(sha256(await readFile(archive)),a.sha256);
				await installCpanArchive({archive,workingRoot: work,prefix,perl: command,mode,environment: installation});
				const leaf=role==="runtime"?"Runtime":"FinReplies",lib=join(prefix,"lib/perl5",interpreter.identity.archname);
				const installed=JSON.parse(await readFile(join(lib,"LeanBridge",leaf,"install-receipt.json")));
				assert.equal(installed.operation,mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
				assert.equal(installed.outputSha256,sha256(await readFile(join(lib,"auto/LeanBridge",leaf,leaf+".so"))));
			}
			await copyFile(new URL("../tests/fixtures/candidate-option-fin-consumers/"+client,import.meta.url),join(app,client));
			const run=async root=>{
				const lib=join(root,"prefix/lib/perl5");
				const result=await runCopied(command,["-I"+join(lib,interpreter.identity.archname),"-I"+lib,client],root,copiedCleanEnvironment);
				assert.equal(result.stdout,"option-fin-valid:9; bare callback rejected before entry\n");
			};
			await run(app);const moved=join(work,"moved prefix");await rename(app,moved);await run(moved);
			console.log([route,configuration,mode,"valid replies and registration checked cold and relocated; no bound-violation credit"].join(" / "));
			await rm(work,{recursive: true});
		}
		await rm(handoff,{recursive: true});
	}
}finally
{await rm(temp,{recursive: true});}
