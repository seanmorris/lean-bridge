/** @file Run the maintained native/WIT signature suites against exact candidate production sources and pinned test code. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {defaultsProduct as product,defaultsHarness,defaultsTrees,defaultsProfiles,defaultsSources,inspectDefaultsRoute} from "./lib/successor-native-defaults.mjs";
import {proofHarness,proofTrees,proofSources,inspectProofRoute,proofPositions} from "./lib/successor-proof-sdks.mjs";

const [checkout,kit,destination,selection=process.env.LEAN_BRIDGE_SIGNATURE_FAMILY??"optional-parameter",...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length&&["optional-parameter","direct-proof-erasure"].includes(selection));
const proof=selection==="direct-proof-erasure",label=proof?"Proof SDK":"Defaults",harness=proof?proofHarness:defaultsHarness;
const trees=proof?proofTrees:defaultsTrees,sources=proof?proofSources:defaultsSources,inspect=proof?inspectProofRoute:inspectDefaultsRoute;
const p=await realpath(checkout),h=await realpath(kit),preflight=destination==="--preflight",out=resolve(destination);process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim();
const verifier=head(fileURLToPath(new URL("..",import.meta.url)));
const clean=()=>{for(const [dir,sha] of [[p,product],[h,harness]])
{assert.equal(head(dir),sha);assert.equal(git(dir,"status","--porcelain","--untracked-files=no").length,0);}};
const helpers=["fixture","packages","native-report","wit-report"].map(s=>"tests/helpers/"+selection+"-"+s+".mjs");
clean();for(const tree of ["src","schema","config","package.json","package-lock.json","tests/fixtures",...helpers])assert.deepEqual(git(h,"rev-parse","HEAD:"+tree),git(p,"rev-parse","HEAD:"+tree));
const load=f=>import(pathToFileURL(join(p,f))),factory=await load(helpers[1]),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const prepare=proof?factory.prepareDirectProofErasureProject:factory.prepareOptionalParameterProject;
const rows=[],tests={},taps={};
if(!preflight)await mkdir(out);
for(const kind of ["native","wit"])
{
	const test="tests/"+selection+"-"+kind+"-installed.test.mjs",source=await readFile(join(h,test));assert.deepEqual(source,git(h,"show","HEAD:"+test));tests[kind]=sha256(source);
	if(!preflight)await mkdir(join(out,kind));
	for(const route of ["ordinary","reviewed"])
	{
		const profiles=defaultsProfiles(kind),author=await prepare(null,{route,profiles});
		try
		{
			assert.equal((await inspectLeanProject(author.projectRoot)).sourceTreeSha256,trees[kind][route]);
			for(const host of profiles)
			{const f="tests/fixtures/"+selection+"-consumers/"+host+"."+(host==="cpp"?"cpp":"c");assert.equal(sha256(git(p,"show","HEAD:"+f)),sources[host]);}
		}
		finally
		{await rm(author.directory,{recursive: true});}
		if(preflight)continue;
		const dir=join(out,kind,route),log=await open(dir+".tap","wx"),flag=(proof?"LEAN_BRIDGE_DIRECT_PROOF_":"LEAN_BRIDGE_OPTIONAL_PARAMETER_")+kind.toUpperCase();
		console.log(label,kind,route,"started",tests[kind]);
		try
		{
			execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",join(h,test)],{cwd: p,env: {...process.env,[flag+"_TEST"]: "1",[flag+"_ROUTES"]: route,[flag+"_OUTPUT"]: dir},stdio: ["ignore",log.fd,log.fd]});
		}
		catch(error)
		{console.error((await readFile(dir+".tap","utf8")).slice(-6500));throw error;}
		finally
		{await log.close();}
		const observed=await inspect(dir,kind,route);rows.push(...observed);taps[kind+"/"+route]=sha256(await readFile(dir+".tap"));
		clean();console.log(label,kind,route,"verified",sha256(canonicalJson(observed)));
	}
}
if(preflight)console.log("Verified four author trees and all original C, C++ and Wasmtime callers",tests);
else
{
	if(proof)proofPositions(rows);
	const b=canonicalJson({product,harness,verifier,tests,taps,rows});await writeFile(join(out,"comparison.json"),b,{flag: "wx"});console.log(label+" paired",sha256(b));
}
