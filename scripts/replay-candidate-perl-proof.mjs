/** @file Independently check the delivered CPAN proof fixture and every ABI/mode installation. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { directProofErasureHostedLanes } from "../tests/helpers/direct-proof-erasure-hosted-archive.mjs";
import { corpusApi,openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { openProofChecker,verifyProofRoute } from "./lib/candidate-proof-checker.mjs";
import { perlProofConfigs,perlProofModes } from "./lib/candidate-perl-proof.mjs";
import { perlProofArchive,qualifyProofPerlInstall } from "./lib/candidate-perl-proof-install-check.mjs";

const [checkout,dest,zip,...rest]=process.argv.slice(2); assert.ok(dest && !rest.length);
const cwd=await realpath(checkout), git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const verifier="19d0c8f38680a03626a7e5b2441d6203f041c7f6", run="48018021590";
const {root,extracted,hostedRun}=await openCorpusUpload("perl-proof",verifier,run,dest,zip);
try
{
	const {job,artifact}=hostedRun;
	assert.equal(job.id,147311780489); assert.equal(artifact.id,16147964953);
	assert.equal(artifact.sha256,"81376baba78f31be114d95c05672bc41a12ff6f1c895c8d14eab94283b341f83");
	const log=corpusApi("jobs/"+job.id+"/logs"); const lines=log.toString().split(/\r?\n/u);
	assert.ok(lines.some(s=>s.includes("Lean (version 4.32.2") && s.includes("f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
	await writeFile(join(root,"job.log"),log,{flag: "wx"});
	const stage=await readFile(join(extracted.root,"fixture-override.mjs.txt"),"utf8"), commands=perlProofConfigs.map(c=>"/home/runner/work/lean-bridge/lean-bridge/.toolchains/perl/"+c+"/bin/perl");
	const helper='"file:///home/runner/work/lean-bridge/lean-bridge/candidate/tests/helpers/copied-fixture-install.mjs"';
	const expected=[
		"export * from "+helper+";"
		, "import {nativeFixtureEnvironment as make} from "+helper+";"
		, "export function nativeFixtureEnvironment(p){return {...make(p),LEAN_BRIDGE_PERLS:JSON.stringify("+JSON.stringify(commands)+")};}"
	];
	assert.equal(stage,expected.join("\n"));
	const source=f=>sha256(git("show",corpusCandidate+":"+f)), test=source("tests/direct-proof-erasure-language-installed.test.mjs"), caller=source("tests/fixtures/direct-proof-erasure-consumers/perl.pl");
	const code=await openProofChecker(cwd,extracted.root), lane=directProofErasureHostedLanes.find(l=>l.key==="language-perl");
	const routes=[], original=[];
	for(const route of ["ordinary","reviewed"])
	{
		const {raw,report,records,meta,tap,verified,checker}=await verifyProofRoute(cwd,extracted.root,code,lane,route);
		const build=report.builds[0], receipt=sha256(meta), packages={};
		assert.deepEqual([build.erasedProofs,build.runtimeParameters,build.packageSetReceiptSha256],[2,1,receipt]);
		assert.equal(report.observation.consumerSha256,caller);
		assert.deepEqual(report.receipt.packages.map(p=>p.role).sort(),["component","runtime"]);
		for(const p of report.receipt.packages) packages[p.role]=await perlProofArchive(records,p,build);
		const runtime=packages.runtime.manifest; assert.equal(packages.component.manifest.runtimeIdentity,runtime.runtimeIdentity);
		assert.equal(packages.component.manifest.runtimeVersion,runtime.version);
		for(const p of report.receipt.packages) assert.deepEqual(p.requires,p.role==="runtime" ? [] : [{ecosystem: "cpan",name: runtime.distribution,version: runtime.version}]);
		const installs=[];
		for(const configuration of perlProofConfigs) for(const mode of perlProofModes)
		{
			assert.equal(lines.filter(s=>s.endsWith("Z "+[route,configuration,mode].join(" "))).length,1);
			const dir=join(extracted.root,route,"installs",configuration,mode);
			installs.push(await qualifyProofPerlInstall({dir,configuration,mode,caller,packages}));
		}
		original.push({route,receipt,verified,installs});
		routes.push({route,receipt,verified,installs,build,checker: source(checker),tap: sha256(tap),report: sha256(raw)});
	}
	const comparison=await readFile(join(extracted.root,"comparison.json"),"utf8");
	assert.equal(comparison,canonicalJson({candidate: corpusCandidate,verifier,test,caller,routes: original}));
	const bytes=canonicalJson({schemaVersion: 1,scope: "installed-four-abi-perl-proof-parameter-and-signature",candidate: corpusCandidate,verifier,test,caller,hosted: hostedRun,comparison: sha256(comparison),log: sha256(log),stage: sha256(stage),routes});
	await writeFile(join(root,"acceptance.json"),bytes,{flag: "wx"}); console.log("Authenticated 16 CPAN installs: "+sha256(bytes));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }
