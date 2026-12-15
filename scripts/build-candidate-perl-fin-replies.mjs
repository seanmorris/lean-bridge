/** @file Build two release pairs for a scalar-only application with independently specified optional Fin replies. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {optionRepliesConfig,optionRepliesFixture,optionRepliesReview,optionReplyContract} from "./lib/candidate-fin-option-replies.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {originalPerlFinBuilds,checkPerlFinAuthor} from "./lib/repaired-perl-fin-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [checkout,binRoot,output,revision=corpusCandidate,...extra]=process.argv.slice(2);
assert.ok(checkout&&binRoot&&output&&!extra.length,"Expected producer checkout, Perl toolchains root, new output directory and optional commit");
assert.match(revision,/^[0-9a-f]{40}$/u);
const cwd=await realpath(checkout),dest=resolve(output),git=(...a)=>execFileSync("git",a,{cwd});
const repair=revision===workshopPackageProduct,preflight=output==="--preflight",old=repair?await originalPerlFinBuilds():null,captures=[];
if(preflight)assert.ok(repair);
assert.ok(!process.env.LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR||process.env.LEAN_BRIDGE_PERL_TEST_GLIBC_FLOOR==="2.38");
const glibc=execFileSync("getconf",["GNU_LIBC_VERSION"],{encoding: "utf8"}).trim();
if(!preflight)assert.ok(/^glibc 2\.(\d+)$/u.test(glibc)&&Number(glibc.split(".")[1])>=38,"Use a Linux host meeting the default CPAN glibc 2.38 floor");
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),revision);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();const load=f=>import(pathToFileURL(join(cwd,f))),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {probeCheckedRecordPerl}=await load("tests/helpers/checked-record-perl-install.mjs");
const lean=await readFile(new URL("../tests/fixtures/candidate-option-fin-consumers/ScalarReplies.lean",import.meta.url));
const review=optionRepliesReview(),reviewHash=sha256(canonicalJson(review)),contract=optionReplyContract(review);
assert.equal(reviewHash,"db5e9da23772219de1d4a5145baeed1dfd1a589a998452bcbdb9074637532be9");
const files=git("ls-tree","-r","--name-only",revision,"--",optionRepliesFixture).toString().trim().split("\n");
assert.deepEqual(files.map(p=>basename(p)),["FinReplies.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"]);
if(repair)
{assert.equal(sha256(lean),old.report.producer.lean);assert.deepEqual(contract,old.report.producer.contract);
	for(const name of ["valid.pl","boundary.pl"])assert.equal(sha256(await readFile(new URL("../tests/fixtures/candidate-option-fin-consumers/"+name,import.meta.url))),old.report.caller[name]);}
if(!preflight)await mkdir(dest);const perls=[],interpreters={},passes={};
for(const abi of preflight?[]:perlProofConfigs)
{
	const bin=await realpath(join(binRoot,abi,"bin/perl"));perls.push(bin);interpreters[abi]=await probeCheckedRecordPerl(abi,bin,dest);
}
for(const pass of preflight?["first"]:["first","second"])for(const route of ["ordinary","reviewed"])
{
	const dir=await mkdtemp(join(tmpdir(),"fin-replies-author-")),src=join(dir,"project"),built=join(dir,"build");
	try
	{
		await mkdir(src);
		for(const f of files)await writeFile(join(src,basename(f)),basename(f)==="FinReplies.lean"?lean:git("show",revision+":"+f),{flag: "wx"});
		const cfg={...optionRepliesConfig(route),targets: {cpan: {module: "LeanBridge::FinReplies",version: "0.001"}}};
		await writeFile(join(src,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
		if(route==="reviewed")await writeFile(join(src,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
		if(repair)assert.equal((await inspectLeanProject(src)).sourceTreeSha256,old.report.producer.passes[pass][route].tree);
		if(preflight)
		{console.log("Verified original optional Fin CPAN author and callers:",route);continue;}
		const options={projectRoot: src,outputRoot: built,targets: ["cpan"],environment: {...process.env,LEAN_BRIDGE_PERLS: JSON.stringify(perls)},cache: {policy: "off",directory: null}};
		const result=await buildCanonicalProject(options);
		const ir=await readFile(join(built,"native/component/binding-ir.json"));assert.deepEqual(optionReplyContract(JSON.parse(ir)),contract);
		await mkdir(join(dest,pass),{recursive: true});const {receipt,receiptSha256}=await retainPackageSetEvidence(built,join(dest,pass,route));
		const archives={};for(const pkg of receipt.packages)
		{
			assert.equal(pkg.target,"cpan");assert.equal(pkg.artifacts.length,1);archives[pkg.role]=pkg.artifacts[0].sha256;
		}
		assert.deepEqual(Object.keys(archives).sort(),["component","runtime"]);
		(passes[pass]??={})[route]={tree: receipt.source.treeSha256,ir: sha256(ir),receipt: receiptSha256,archives};
		if(repair)
		{
			assert.deepEqual([result.project,result.output,result.targets],[await realpath(src),await realpath(built),["cpan"]]);
			const ref=passes[pass][route];assert.deepEqual(ref,old.report.producer.passes[pass][route]);
			captures.push({
				pass
				, route
				, product: revision
				, author: sha256(result.project)
				, output: sha256(result.output)
				, targets: result.targets
				, cache: options.cache
				, config: sha256(await readFile(join(src,"lean-bridge.exports.json")))
				, review: route==="reviewed"?sha256(await readFile(join(src,"api.binding-ir.json"))):null,...ref});
		}
		console.log([pass,route,receiptSha256].join(" "));
	}
	finally
	{await rm(dir,{recursive: true});}
}
if(preflight)
{clean();process.exit(0);}
assert.deepEqual(passes.first,passes.second);assert.notEqual(passes.first.ordinary.tree,passes.first.reviewed.tree);
assert.notEqual(passes.first.ordinary.receipt,passes.first.reviewed.receipt);
const producer={schemaVersion: 1,revision,glibc,floor: "2.38",node: process.version,lean: sha256(lean),review: reviewHash,contract,interpreters,passes,...repair?{captures}:{}};
if(repair)checkPerlFinAuthor(old,producer);
clean();await writeFile(join(dest,"author.json"),canonicalJson(producer),{flag: "wx"});
