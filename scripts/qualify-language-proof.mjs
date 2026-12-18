/** @file Run each immutable product's actual installed-client test with the compiler cache disabled. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {installPackagedProofPythonFloors} from "./lib/candidate-proof-python.mjs";
import {languageProofClients,languageProofTest,languageProofTitle,inspectLanguageProofRoute} from "./lib/language-proof-acceptance.mjs";
const [product,profile,destination,...extra]=process.argv.slice(2);
assert.ok(["c601940973e36c37c08b118f29538180f435b2ae","f3376a057d6bef9e0a88ea157d7e21c4245dfcf9"].includes(product));
assert.ok(Object.hasOwn(languageProofClients,profile)&&destination&&!extra.length);
const pre=destination==="--preflight",out=resolve(destination),cwd=await realpath("."),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};
clean();const test="tests/direct-proof-erasure-language-installed.test.mjs",client=languageProofClients[profile],source=await readFile(test);
assert.deepEqual(source,git("show","HEAD:"+test));assert.equal(sha256(source),languageProofTest);
assert.equal(sha256(await readFile("tests/fixtures/direct-proof-erasure-consumers/"+profile+"."+client.ext)),client.caller);
const load=p=>import(pathToFileURL(join(cwd,p))),{prepareDirectProofErasureProject}=await load("tests/helpers/direct-proof-erasure-packages.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const verifier=execFileSync("git",["rev-parse","HEAD"],{cwd: fileURLToPath(new URL("..",import.meta.url)),encoding: "utf8"}).trim(),rows=[];
if(!pre)await mkdir(out);
for(const route of ["ordinary","reviewed"])
{
	const author=await prepareDirectProofErasureProject(null,{route,profiles: [profile]});
	try
	{assert.equal((await inspectLeanProject(author.projectRoot)).sourceTreeSha256,client[route]);}finally
	{await rm(author.directory,{recursive: true});}
	if(pre)continue;
	const folder=join(out,route),captures=join(folder,"captures"),records=join(folder,"records");await mkdir(folder);await mkdir(captures);
	const tap=await open(join(folder,"run.tap"),"wx");console.log("Language proof",profile,route,"started",languageProofTest);
	try
	{
		execFileSync(process.execPath,["--import",fileURLToPath(new URL("./observe-managed-null-build.mjs",import.meta.url)),"--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern=^"+languageProofTitle(profile,route)+"$",test],
			{cwd,stdio: ["ignore",tap.fd,tap.fd]
				, env: {...process.env
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_TEST: "1"
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_PROFILE: profile
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_ROUTES: route
					, LEAN_BRIDGE_DIRECT_PROOF_LANGUAGE_OUTPUT: records
					, LEAN_BRIDGE_LANGUAGE_PROOF_BUILDS: captures}});
	}catch(e)
	{console.error((await readFile(join(folder,"run.tap"),"utf8")).slice(-8000));throw e;}finally
	{await tap.close();}
	const row=await inspectLanguageProofRoute(folder,profile,route,product);
	if(profile==="python")
	{
		const report=JSON.parse(await readFile(join(records,"report.json"))),[wheel]=row.builds[0].archives;
		const inner=execFileSync("unzip",["-p",join(records,"handoff",wheel.path),"lean_directprooferasure/lean_bridge/package-receipt.json"]);
		row.floors=await installPackagedProofPythonFloors(report,records,[process.env.PY311,process.env.PY312],wheel.sha256,sha256(inner));
	}
	rows.push(row);console.log("Language proof",profile,route,"verified",sha256(canonicalJson(row)));clean();
}
if(pre)console.log("Matched",profile,"test, public client and both source trees at",product,"(no build claimed)");
else
{
	assert.equal(new Set(rows.flatMap(r=>r.builds.flatMap(b=>[b.author,b.output]))).size,8);
	const raw=canonicalJson({product,verifier,profile,test: languageProofTest,rows});await writeFile(join(out,"comparison.json"),raw,{flag: "wx"});
	console.log("Language proof",profile,"paired",sha256(raw));
}
