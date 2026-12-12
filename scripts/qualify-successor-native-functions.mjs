/** @file Build an immutable product twice and exercise six released SDKs without the producer or author directories. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,open,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {functionsAuthor,functionsHarness,functionsHosts as targets,functionsProduct,functionsRoutes,functionsTest as test,functionsTrees,inspectNativeFunctions,nativeFunctionProductInputs} from "./lib/successor-native-functions.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair";if(repair)args.shift();
const checkout=args.shift(),harness=repair?checkout:args.shift(),[dest,...extra]=args;assert.ok(dest&&!extra.length);
const product=repair?workshopPackageProduct:functionsProduct,kit=repair?product:functionsHarness;
const p=await realpath(checkout),h=await realpath(harness),out=resolve(dest),preflight=dest==="--preflight",temp=tmpdir();
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=d=>git(d,"rev-parse","HEAD").toString().trim();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),read=f=>git(p,"show",product+":"+f);
const clean=()=>{for(const [d,id] of [[p,product],[h,kit]])
{assert.equal(head(d),id);assert.equal(git(d,"status","--porcelain","--untracked-files=no").length,0);}};
clean();if(repair)for(const [path,id] of Object.entries(nativeFunctionProductInputs))
	assert.equal(git(p,"rev-parse",product+":"+path).toString().trim(),id,path);
else for(const t of ["src","schema","tests/fixtures","tests/helpers/staged-quote-project.mjs","tests/helpers/owned-aggregate-fixture.mjs"])
	assert.deepEqual(git(p,"rev-parse","HEAD:"+t),git(h,"rev-parse","HEAD:"+t));
const source=git(h,"show",kit+":"+test);assert.deepEqual(await readFile(join(h,test)),source);
const load=s=>import(pathToFileURL(join(p,s)));process.chdir(p);
const {prepareStagedQuoteProject}=await load("tests/helpers/staged-quote-project.mjs"),{inspectLeanProject}=await load("src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),environment=nativeFixtureEnvironment(targets);
const roots={},reports={},observed={},hash=v=>sha256(canonicalJson(v));
if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	const folder=join(out,pass);roots[pass]={};
	if(!preflight)await mkdir(folder);
	for(const route of functionsRoutes)
	{
		const work=await mkdtemp(join(temp,"native-function-build-")),projectRoot=join(work,"author"),outputRoot=join(work,"producer");
		try
		{
			await prepareStagedQuoteProject(projectRoot,route,targets,{hostFunctions: true,ticketExchange: true});
			assert.equal((await inspectLeanProject(projectRoot)).sourceTreeSha256,functionsTrees[route]);
			assert.equal(sha256(await readFile(join(projectRoot,"Owned.lean"))),functionsAuthor);
			if(preflight)continue;
			roots[pass][route]=sha256(work);console.log("Native functions",pass,route,"started",roots[pass][route]);
			await buildCanonicalProject({projectRoot,outputRoot,targets,environment,cache: {policy: "off",directory: null}});
			await retainPackageSetEvidence(outputRoot,join(folder,"sets",route));
			const author=join(folder,"author",route);await mkdir(author,{recursive: true});
			await copyFile(join(outputRoot,"native/component/model.json"),join(author,"model.json"));
			for(const f of ["lean-bridge.exports.json",...route==="reviewed"?["api.binding-ir.json"]:[]])
				await copyFile(join(projectRoot,f),join(author,f));
		}
		finally
		{await rm(work,{recursive: true,force: true});}
	}
	if(preflight)
	{console.log("Verified both native functions author trees and the original public consumers");continue;}
	const work=await mkdtemp(join(temp,"native-function-install-")),tap=join(folder,"run.tap"),log=await open(tap,"wx");
	const env={...environment,TMPDIR: work,LEAN_BRIDGE_C_WIT_APP_REPLAY: join(folder,"sets"),LEAN_BRIDGE_C_WIT_APP_OUTPUT: join(folder,"reports")};
	delete env.LEAN_BRIDGE_C_WIT_APP_KEEP;
	try
	{execFileSync(process.execPath,["--test","--test-reporter=tap","--test-concurrency=1",test],{cwd: h,env,stdio: ["ignore",log.fd,log.fd]});}
	catch(error)
	{console.error((await readFile(tap,"utf8")).slice(-8000));throw error;}
	finally
	{await log.close();await rm(work,{recursive: true,force: true});}
	const rows=await inspectNativeFunctions(folder,read);observed[pass]=rows.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>k!=="report")));reports[pass]=rows.map(r=>r.report);
	if(pass==="second")
	{
		assert.deepEqual(observed.second,observed.first,"Independent releases or author identities differed");
		for(const r of rows)await rm(join(folder,"sets",r.route,r.archive.path));
	}
	clean();console.log("Native functions",pass,"verified",hash(rows));
}
if(!preflight)
{
	assert.equal(new Set(Object.values(roots).flatMap(Object.values)).size,4);
	const b=canonicalJson({product,harness: kit,verifier,test: sha256(source),roots,rows: observed.first,reports,...repair?{inputs: nativeFunctionProductInputs}:{}});
	await writeFile(join(out,"comparison.json"),b,{flag: "wx"});console.log("Native functions paired",sha256(b));
}
