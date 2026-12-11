/** @file Build the immutable ownership product twice with an explicitly pinned, test-only harness. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,open,readFile,readdir,realpath,rename,rm,symlink,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {ownerProduct,ownerHarness,inspectOwnerBuild} from "./lib/successor-owned-native.mjs";

const [checkout,kit,destination,...rest]=process.argv.slice(2);assert.ok(checkout&&kit&&destination&&!rest.length);
const candidate=await realpath(checkout),harness=await realpath(kit),preflight=destination==="--preflight";
const git=(cwd,...args)=>execFileSync("git",args,{cwd,maxBuffer: 16<<20});
const read=p=>git(candidate,"show",ownerProduct+":"+p),hash=v=>sha256(canonicalJson(v));
for(const [dir,id] of [[candidate,ownerProduct],[harness,ownerHarness]])
{
	assert.equal(git(dir,"rev-parse","HEAD").toString().trim(),id);assert.equal(git(dir,"status","--porcelain","--untracked-files=no").length,0);
	for(const [path,tree] of Object.entries({src: "66444f7b1a66bcb593dc2e86498a838187ef2b41",schema: "cfc23725515236993e028ee0277725177422e903","tests/fixtures": "6096402044ebd915f0f932fe5016f9af9b19d110"}))
		assert.equal(git(dir,"rev-parse",id+":"+path).toString().trim(),tree);
}
const test="tests/owned-checked-record-native-packaging.test.mjs";
const overlay=[test,...["copied-fixture-install","owned-native-relocation","pkg-config-arguments"].map(s=>"tests/helpers/"+s+".mjs")],inputs={};
for(const path of overlay)inputs[path]=sha256(git(harness,"show",ownerHarness+":"+path));
const output=preflight?null:resolve(destination);if(output)await mkdir(output);
const results={},roots={};
for(const pass of preflight?["preflight"]:["first","second"])
{
	const stage=await mkdtemp(join(output??tmpdir(),".lb-ownership-")),scratch=join(stage,"tmp");
	try
	{
		await mkdir(join(stage,"tests/helpers"),{recursive: true});await mkdir(scratch);roots[pass]=sha256(scratch);
		for(const part of ["src","schema","scripts","package.json","tests/fixtures"])await symlink(join(candidate,part),join(stage,part));
		for(const name of await readdir(join(candidate,"tests/helpers")))
		{
			const path="tests/helpers/"+name;if(!overlay.includes(path))await symlink(join(candidate,path),join(stage,path));
		}
		for(const path of overlay)await writeFile(join(stage,path),git(harness,"show",ownerHarness+":"+path),{flag: "wx"});
		const env={...process.env,TMPDIR: scratch,LEAN_BRIDGE_OWNED_CHECKED_RECORD_NATIVE_TEST: preflight?"0":"1"};delete env.LEAN_BRIDGE_OWNED_CHECKED_RECORD_NATIVE_ROUTES;
		const args=["--test","--test-reporter=tap","--test-concurrency=1","--test-name-pattern=^installed .* owned checked records execute through C and C\\+\\+ archives$",test];
		if(preflight)
		{
			const tap=execFileSync(process.execPath,args,{cwd: stage,env,encoding: "utf8"});
			assert.match(tap,/^# pass 0\n# fail 0\n# cancelled 0\n# skipped 4$/mu);console.log("Four original ownership consumers selected; pinned harness "+hash(inputs));continue;
		}
		console.log("Owned native "+pass+" started "+roots[pass]);
		const path=join(stage,"run.tap"),stream=await open(path,"wx");
		try
		{execFileSync(process.execPath,args,{cwd: stage,env,stdio: ["ignore",stream.fd,stream.fd]});}
		catch(err)
		{console.error((await readFile(path,"utf8")).slice(-10000));throw err;}
		finally
		{await stream.close();}
		const build=join(output,pass);await rename(join(stage,"build/owned-checked-record-native-packaging"),build);await rename(path,join(build,"run.tap"));
		results[pass]=await inspectOwnerBuild(build,read);console.log("Owned native "+pass+" verified "+hash(results[pass]));
	}
	finally
	{await rm(stage,{recursive: true,force: true});}
}
if(!preflight)
{
	assert.notEqual(roots.first,roots.second);assert.deepEqual(results.first.sets,results.second.sets);assert.deepEqual(results.first.sites,results.second.sites);
	const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[0-9a-f]{40}$/u);
	const comparison={schemaVersion: 1,product: ownerProduct,harness: ownerHarness,verifier,inputs,roots,results};
	await writeFile(join(output,"comparison.json"),canonicalJson(comparison),{flag: "wx"});console.log("Owned native paired "+hash(comparison));
}
