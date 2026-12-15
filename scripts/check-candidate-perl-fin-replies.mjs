/** @file Consume the exact CPAN archives on four interpreter ABIs, in both native installation modes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {optionReplyContract,optionRepliesReview} from "./lib/candidate-fin-option-replies.mjs";
import {perlFinConsumer} from "./lib/candidate-perl-fin-consumer.mjs";
import {perlProofConfigs,perlProofModes} from "./lib/candidate-perl-proof.mjs";
import {finReplyStatus} from "./lib/candidate-perl-fin-verdict.mjs";
import {perlFinMatrix} from "./lib/candidate-perl-fin-matrix.mjs";
import {checkPerlFinRepair,originalPerlFinBuilds} from "./lib/repaired-perl-fin-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const [input,trusted,binRoot,output,...extra]=process.argv.slice(2);
assert.ok(input&&binRoot&&output&&(!extra.length||extra.length===2&&extra[0]==="--checkout"),"Expected release directory, trusted author.json SHA, interpreter root and new output file");assert.match(trusted,/^[a-f0-9]{64}$/u);
await assert.rejects(lstat(resolve(output)),{code: "ENOENT"});
const root=await realpath(input),raw=await readFile(join(root,"author.json"));assert.equal(sha256(raw),trusted);
const author=JSON.parse(raw);assert.equal(author.floor,"2.38");assert.deepEqual(author.contract,optionReplyContract(optionRepliesReview()));
const repair=author.revision===workshopPackageProduct;assert.equal(Boolean(extra.length),repair);
const cwd=repair?await realpath(extra[1]):null;
if(repair)
{const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();assert.equal(git("rev-parse","HEAD"),author.revision);assert.equal(git("status","--porcelain","--untracked-files=no"),"");}
assert.equal(author.schemaVersion,1);assert.match(author.revision,/^[a-f0-9]{40}$/u);
assert.equal(author.lean,sha256(await readFile(new URL("../tests/fixtures/candidate-option-fin-consumers/ScalarReplies.lean",import.meta.url))));
assert.equal(author.review,sha256(canonicalJson(optionRepliesReview())));
assert.deepEqual(author.passes.first,author.passes.second);assert.deepEqual(Object.keys(author.interpreters).sort(),perlProofConfigs.toSorted());
const caller={};for(const name of ["valid.pl","boundary.pl"])
	caller[name]=sha256(await readFile(new URL("../tests/fixtures/candidate-option-fin-consumers/"+name,import.meta.url)));
const traceRoot=resolve(output)+".installs";await mkdir(traceRoot);
const sets=new Map(),runs=[],inodes=new Set();
for(const pass of ["first","second"])for(const route of ["ordinary","reviewed"])
{
	const handoff=join(root,pass,route),ref=author.passes[pass][route];
	const receipt=JSON.parse(await readFile(join(handoff,"package-set-receipt.json")));
	for(const p of receipt.packages)
	{
		const f=join(handoff,p.artifacts[0].path),s=await lstat(f,{bigint: true}),id=s.dev+":"+s.ino;
		assert.equal(await realpath(f),f);assert.ok(s.isFile()&&s.nlink===1n&&!inodes.has(id));inodes.add(id);
	}
	for(const abi of perlProofConfigs)for(const mode of perlProofModes)
	{
		const command=await realpath(join(binRoot,abi,"bin/perl"));
		const {observations,...r}=await perlFinConsumer(handoff,ref,command,author.interpreters[abi],mode,join(traceRoot,pass,route,abi,mode),repair?{loadCandidate: f=>import(pathToFileURL(join(cwd,f)))}:{});
		const key=sha256(canonicalJson(observations));sets.set(key,observations);
		runs.push({pass,route,abi,...r,observations: key});
		console.log([pass,route,abi,mode,finReplyStatus(observations).status,key].join(" "));
	}
}
const samples=Object.fromEntries(sets),verdict=Object.fromEntries([...sets].map(([k,v])=>[k,finReplyStatus(v)]));
const report={schemaVersion: 1,scope: "installed-perl-optional-fin-boundaries",author: trusted,producer: author,revision: author.revision,caller,runs,samples,verdict};
const result=perlFinMatrix(report);await writeFile(resolve(output),canonicalJson(report),{flag: "wx"});
if(repair)checkPerlFinRepair(await originalPerlFinBuilds(),report);
if(result.status!=="passed")process.exitCode=2;
