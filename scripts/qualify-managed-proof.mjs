/** @file Run the unchanged .NET or JVM proof-erasure suites on an exact product checkout, with observed uncached compiles. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {directProofErasureManagedGroups} from "../tests/helpers/direct-proof-erasure-managed-report.mjs";
import {inspectManagedProofRoute,managedProofCallers,managedProofTest,managedProofTrees,managedProofTitle} from "./lib/managed-proof-acceptance.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
const [checkout,product,group,destination,...rest]=process.argv.slice(2);
assert.ok([workshopPackageProduct,successorNpmProduct].includes(product)&&Object.hasOwn(managedProofTrees,group)&&destination&&!rest.length);
const cwd=await realpath(checkout),out=resolve(destination),pre=destination==="--preflight";process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();const test="tests/direct-proof-erasure-managed-installed.test.mjs",b=await readFile(test);assert.deepEqual(b,git("show","HEAD:"+test));assert.equal(sha256(b),managedProofTest);
const verifier=execFileSync("git",["rev-parse","HEAD"],{cwd: fileURLToPath(new URL("..",import.meta.url)),encoding: "utf8"}).trim();
const load=p=>import(pathToFileURL(join(cwd,p))),{prepareDirectProofErasureProject}=await load("tests/helpers/direct-proof-erasure-packages.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const profiles=directProofErasureManagedGroups[group],rows=[];
for(const profile of profiles)
{const [ext,pin]=managedProofCallers[profile];assert.equal(sha256(await readFile("tests/fixtures/direct-proof-erasure-consumers/"+profile+"."+ext)),pin);}
if(!pre)await mkdir(out);
for(const route of ["ordinary","reviewed"])
{
	const author=await prepareDirectProofErasureProject(null,{route,profiles});
	try
	{assert.equal((await inspectLeanProject(author.projectRoot)).sourceTreeSha256,managedProofTrees[group][route]);}
	finally
	{await rm(author.directory,{recursive: true});}
	if(pre)continue;
	const folder=join(out,route),dir=join(folder,"captures");await mkdir(folder);await mkdir(dir);const tap=await open(join(folder,"run.tap"),"wx");
	console.log("Managed proof",group,route,"started",managedProofTest);
	try
	{execFileSync(process.execPath,["--import",fileURLToPath(new URL("./observe-managed-null-build.mjs",import.meta.url)),"--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+managedProofTitle(group,route)+"$",test],{cwd
		, env: {...process.env
			, LEAN_BRIDGE_DIRECT_PROOF_MANAGED_TEST: "1"
			, LEAN_BRIDGE_DIRECT_PROOF_MANAGED_GROUP: group
			, LEAN_BRIDGE_DIRECT_PROOF_MANAGED_ROUTES: route
			, LEAN_BRIDGE_DIRECT_PROOF_MANAGED_OUTPUT: join(folder,"records")
			, LEAN_BRIDGE_MANAGED_PROOF_BUILDS: dir}
		, stdio: ["ignore",tap.fd,tap.fd]});
	}catch(e)
	{console.error((await readFile(join(folder,"run.tap"),"utf8")).slice(-7000));throw e;}finally
	{await tap.close();}
	const observed=await inspectManagedProofRoute(folder,group,route,product);rows.push(observed);console.log("Managed proof",group,route,"verified",sha256(canonicalJson(observed)));clean();
}
if(pre)console.log("Matched",group,"public proof-erasure callers and both exact author trees on",product,"(no builds claimed)");
else
{
	assert.equal(new Set(rows.flatMap(r=>r.builds.flatMap(b=>[b.author,b.output]))).size,8);
	const data=canonicalJson({product,verifier,test: managedProofTest,group,rows});await writeFile(join(out,"comparison.json"),data,{flag: "wx"});console.log("Managed proof",group,"paired",sha256(data));
}
