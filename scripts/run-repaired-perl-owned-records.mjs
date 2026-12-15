/** @file Preflight the original fixture or authenticate a complete, newly built CPAN ownership trial before upload. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {workshopPackageProduct as product} from "./lib/workshop-package-repair.mjs";
import {inspectPerlOwnerTrial,perlOwnerInputs,perlOwnerReference,sharePerlOwnerRuntime} from "./lib/repaired-perl-owned-records.mjs";
import {ownedCheckedRecordHostedLanes} from "../tests/helpers/owned-checked-record-hosted-contracts.mjs";
const [checkout,action,...extra]=process.argv.slice(2);assert.ok(checkout&&action&&!extra.length);
const cwd=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd}),read=p=>git("show",product+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const inputs=perlOwnerInputs(read);for(const [p,h] of Object.entries(inputs))assert.equal(sha256(await readFile(join(cwd,p))),h,p);
const load=p=>import(pathToFileURL(join(cwd,p)).href),ref=await perlOwnerReference(),sum=v=>sha256(canonicalJson(v));
const {ownedCheckedRecordFixture}=await load("tests/helpers/owned-checked-record-fixture.mjs"),{ownedCheckedRecordNativeSelection: select}=await load("tests/helpers/owned-checked-record-native-fixture.mjs");
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),authors={};
for(const {route,tree} of ref.sites.rows)
{
	const dir=await mkdtemp(join(tmpdir(),"lb-owner-cpan-source-"));
	try
	{
		const root=join(dir,"author"),f=select(route,["cpan"]);await cp(join(cwd,ownedCheckedRecordFixture),root,{recursive: true});
		await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(f.configuration));
		if(f.authorRoute==="reviewed")await writeFile(join(root,"api.binding-ir.json"),canonicalJson(f.reviewedIr),{flag: "wx"});
		assert.equal((await inspectLeanProject(root)).sourceTreeSha256,tree);authors[route]={tree,config: sum(f.configuration),review: f.authorRoute==="reviewed"?sum(f.reviewedIr):null};
	}finally
	{await rm(dir,{recursive: true});}
}
if(action==="--preflight")
{console.log("Verified four CPAN author trees and both original callers",sum({inputs,authors}));process.exit(0);}
const out=await realpath(action),pass=process.env.PERL_OWNER_TRIAL,verifier=process.env.GITHUB_SHA;
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.match(verifier,/^[a-f0-9]{40}$/u);assert.ok(["first","second"].includes(pass));
assert.equal(process.env.GITHUB_REF_NAME,"ci/vo1224-repaired-perl-owned-"+pass+"/"+verifier);
const original=join(out,"original"),captures=[];
for(const route of Object.keys(authors))
{
	const b=JSON.parse(await readFile(join(out,"captures",route+".json")));captures.push(b);
	assert.deepEqual([b.tree,b.config,b.review],Object.values(authors[route]));
	console.log(pass+"/"+route+" Perl compiler "+sum(b));
}
const {producer,sites}=await inspectPerlOwnerTrial(original,captures,read);
const comparison={schemaVersion: 1,product,verifier,pass,inputs,authors,captures,producer,sites};
await writeFile(join(out,"comparison.json"),canonicalJson(comparison),{flag: "wx"});
await sharePerlOwnerRuntime(join(original,ownedCheckedRecordHostedLanes.perl.packaging),false);
console.log(pass+" original Perl ownership build and calls "+sum(comparison));
