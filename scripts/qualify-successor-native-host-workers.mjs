/** @file Install both object-worker SDKs, run the two original link orders, then physically move and reoccupy the prefix. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nestedProduct as product} from "./lib/successor-native-nested.mjs";
import {moveWorkshopPair} from "./lib/successor-workshop-move.mjs";
import {prepareNativeWorkerAuthor,workerPins} from "./lib/successor-native-worker-project.mjs";
import {checkWorkerHandoff,inspectWorker,workerHash,workerOrders,workerOutput,workerPositions,workerReviewBytes,workerRoutes,workerSupport} from "./lib/successor-native-worker-sdk.mjs";

const [checkout,destination,h,...extra]=process.argv.slice(2);assert.ok(destination&&Object.hasOwn(workerPins,h)&&!extra.length);
const p=await realpath(checkout),out=resolve(destination),preflight=destination==="--preflight";process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim(),verifier=head(fileURLToPath(new URL("..",import.meta.url)));
const clean=()=>{assert.equal(head(p),product);assert.equal(git(p,"status","--porcelain","--untracked-files=no").length,0);};clean();
const load=f=>import(pathToFileURL(join(p,f))),frozen=f=>git(p,"show",product+":"+f),save=(f,obj)=>writeFile(f,canonicalJson(obj),{flag: "wx"});
const {inspectLeanProject}=await load("src/analyze/lean-project.mjs"),{buildCanonicalProject}=await load("src/build/canonical-build.mjs");
const {prepareStaticWorkerProject}=await load("tests/helpers/static-worker-project.mjs"),{nativeFixtureEnvironment}=await load("tests/helpers/copied-fixture-install.mjs"),{retainPackageSetEvidence}=await load("tests/helpers/package-set.mjs");
const caller=frozen("tests/fixtures/static-host-workers/consumer."+h),support=h==="c"?frozen("tests/fixtures/c-host-members/consumer.c"):null;
assert.equal(sha256(caller),workerPins[h].caller);if(support)assert.equal(sha256(support),workerSupport);
const review=workerReviewBytes(h);checkWorkerHandoff(h,JSON.parse(review));const passes={};if(!preflight)await mkdir(out);
for(const pass of preflight?["preflight"]:["first","second"])
{
	const builds=[],pairs=[],sdks={};passes[pass]={builds,pairs};
	for(const route of workerRoutes)
	{
		const dir=join(out,pass,route),work=await mkdtemp(join(tmpdir(),"worker-author-")),root=sha256(work),project=join(work,"project"),release=join(work,"release");
		try
		{
			await prepareNativeWorkerAuthor(project,h,route,{inspectLeanProject,prepareStaticWorkerProject},review);if(preflight)continue;
			console.log("Worker SDK",pass,route,"started",root);
			await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: [h],environment: nativeFixtureEnvironment([h]),cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			await mkdir(dir,{recursive: true});await retainPackageSetEvidence(release,join(dir,"handoff"));
			for(const f of ["binding-ir.json","host-export-evidence.json"])await copyFile(join(release,f),join(dir,f));
		}
		finally
		{await rm(work,{recursive: true});}
		await assert.rejects(access(work),{code: "ENOENT"});
		const {sdk,facts}=await inspectWorker(dir,h,route);sdks[route]=sdk;const entry={root,facts};builds.push(entry);await save(join(dir,"author.json"),{root});
		if(pass==="second")assert.deepEqual(facts,passes.first.builds[builds.length-1].facts);
		console.log("Worker SDK",pass,route,"built",workerHash(entry));clean();
	}
	if(preflight)continue;
	for(const route of ["ordinary","reviewed"])for(const order of workerOrders)
	{
		const pair={route,...await moveWorkshopPair(sdks[route],sdks.peer,caller,order,{output: workerOutput(h),support})};
		pairs.push(pair);await save(join(out,pass,route,order.join("-")+".json"),pair);console.log("Worker SDK",pass,route,order.join("-"),"verified",workerHash(pair));
	}
	if(pass==="second")for(const {archivePath} of Object.values(sdks))await rm(archivePath);
}
if(preflight)console.log(h,"all three worker author identities and original applications match their historical pins");
else
{workerPositions(passes,h);const result={product,verifier,host: h,passes};await save(join(out,"comparison.json"),result);console.log("Worker SDK paired",workerHash(result));}
