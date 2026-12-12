/** @file Independently replay the actual wasm32 packet archives, locks, delivered host files and public callers. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {assertTrialNames,readTrialJson} from "./lib/candidate-trial-handoff.mjs";
import {checkFinHandoffTree} from "./lib/candidate-direct-fin-host-replay.mjs";
import {checkContainerAuthor} from "./lib/candidate-native-container-author.mjs";
import {openZendPackages,checkInstalledZendDeployment} from "./lib/candidate-zend-direct-fin-replay.mjs";
import {checkPhpWasmBuild} from "./lib/candidate-php-wasm-build.mjs";
import {zendPacketMembers,zendPacketSuites} from "./lib/candidate-zend-packet-fields.mjs";
import {checkZendPacketOrigin,zendPacketProducerFor,zendPacketUpload} from "./lib/candidate-zend-packet-origin.mjs";
import {zendPacketKeys} from "./lib/candidate-zend-packet-cells.mjs";
import {installedSuiteUpload} from "./lib/candidate-suite-replay.mjs";
import {successorPhpWasmOrigin,successorPhpWasmBuildEvents} from "./lib/successor-php-wasm-origin.mjs";
import {originalPhpEmbeddedResults} from "./lib/successor-php-embedded-results.mjs";

const args=process.argv.slice(2),unified=args[0]==="--successor",ids=unified?args.splice(0,3):null;
const [checkout,id,out,saved,...extra]=args,suite="php-wasm-"+id;
assert.ok(checkout&&out&&!extra.length&&Object.hasOwn(zendPacketSuites,suite),"Expected CHECKOUT aliases|variants NEW_RECEIPT [ORIGINAL_ZIP]");
const lane=unified?successorPhpWasmOrigin(suite,Number(ids[1]),Number(ids[2])):zendPacketProducerFor(id),product=lane.artifactProduct??corpusCandidate;
const cwd=await realpath(checkout),output=resolve(out),zip=saved&&await realpath(saved);
const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href),helper=n=>load("tests/helpers/"+n+".mjs");
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);clean();
if(unified)process.chdir(cwd);
/** Load the historical packet producer; the successor uses a separate six-upload workflow. */
function frozenUpload()
{
	const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);
	const page=api("runs/"+run.id+"/artifacts?per_page=100"),found=page.artifacts.find(v=>v.name===zendPacketUpload(id));assert.ok(found);
	const a=api("artifacts/"+found.id),log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
	const buildEvents=checkZendPacketOrigin(id,run,job,page,a,events);
	return {run,job,a,log,buildEvents};
}
const {run,job,a,log,buildEvents}=unified?(()=>{
	const data=installedSuiteUpload(lane,suite);return {...data,buildEvents: successorPhpWasmBuildEvents(data.events)};
})():frozenUpload();
assert.ok(buildEvents.some(s=>s.startsWith("Lean (version 4.32.2,")&&s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
const alias=id==="aliases",key=alias?"alias":"variant",fixture=await helper("php-wasm-"+key+"-fixture");
const caller=alias?fixture.phpWasmAliasConsumer:fixture.phpWasmVariantConsumer,request=alias?fixture.phpWasmAliasRequest:fixture.phpWasmVariantRequest,settings=alias?fixture.phpWasmAliasSettings:fixture.phpWasmVariantSettings;
const sourceFile="tests/fixtures/"+key+"-consumers/php-wasm.php",testFile="tests/"+suite+".test.mjs",source=git("show",product+":"+sourceFile);
assert.deepEqual(await readFile(join(cwd,sourceFile)),source);assert.equal(sha256(caller("weak","ordinary-source")),sha256(source));
const {generateCopiedPhpZendAdapter}=await load("src/backends/php/copied-zend.mjs");
const declarations=(api,model)=>{assert.equal(api,generateCopiedPhpZendAdapter(model.bindingIr,{integerBits: 32})["src/Api.php"]);return model.bindingIr.declarations.map(d=>d.id);};
const logged=(suffix)=>{const hits=buildEvents.filter(s=>/^[a-f0-9]{64} {2}/u.test(s)&&s.endsWith(suffix));assert.equal(hits.length,1,suffix);return hits[0].slice(0,64);};
const tools={nodeSha: logged("/node"),chromium: logged("/chrome"),runtime: logged("  build/candidate-runtime/php-wasm-runtime/runtime.json"),lock: logged("  build/php-wasm-host/package-lock.json")};
const versions=buildEvents.filter(s=>/^v22\.\d+\.\d+$/u.test(s));assert.equal(versions.length,1);tools.node=versions[0];
const hash=v=>sha256(canonicalJson(v)),routes=["ordinary-source","reviewed-ir"],passes=["first","second"];
await withBoundedCandidateArchive(a,zip,240,async root=>{
	await assertTrialNames(root,["first","second","comparison.json"]);
	const c=await readTrialJson(join(root,"comparison.json")),comparison=hash(c);
	assert.deepEqual(c,{candidate: product,verifier: lane.verifier,suite,test: sha256(git("show",product+":"+testFile)),rows: c.rows});
	assert.deepEqual(buildEvents.filter(s=>s===suite+" first started"||s===suite+" second started"||s.startsWith(suite+" checked: ")),[suite+" first started",suite+" second started",suite+" checked: "+comparison]);
	const originals={},packages={},members={};
	for(const pass of passes)
{
		const base=join(root,pass);await assertTrialNames(base,["report.json","run.tap",...routes]);
		const report=await readTrialJson(join(base,"report.json"));assert.equal(report.schemaVersion,1);
		const rows=await checkPhpWasmBuild(base,suite);assert.deepEqual(rows,c.rows);
		for(const [i,r] of rows.entries())
{
			const route=r.path;assert.equal(route,routes[i]);const d=join(base,route),handoff=join(d,"handoff");
			await assertTrialNames(d,["handoff","model.json","lean-bridge.exports.json","php-wasm-package-set.json",...i?["reviewed.binding-ir.json"]:[]]);
			assert.equal(await checkContainerAuthor(id,route,d,git,helper,"php-wasm",product),r.sourceTree);
			const set=await readTrialJson(join(d,"php-wasm-package-set.json")),modelBytes=await readFile(join(d,"model.json"));
			const receipt=await readTrialJson(join(handoff,"package-set-receipt.json"));
			await checkFinHandoffTree(handoff,["package-set-receipt.json","package-set-receipt.json.sha256",...r.packages.flatMap(p=>p.artifacts.map(a=>a.path))]);
			const sources={original: Object.fromEntries(["weak","strict"].map(mode=>[mode,caller(mode,route)]))};
			const rec=await openZendPackages({handoff,receipt,modelBytes,release: r,group: {tools},packageSet: set},{settings,sources,request,declarations});
			const original=report.reports[i];assert.equal(original.path,route);
			checkInstalledZendDeployment(original.phpWasm,"original",rec.packages.zend,rec.replayContext);
			for(const text of Object.values(sources.original))assert.deepEqual(r.packet.members,zendPacketMembers(suite,JSON.parse(modelBytes).bindingIr,text));
			assert.deepEqual([r.packet.node,r.packet.browser,r.runtime],[tools.nodeSha,tools.chromium,tools.runtime]);
			assert.ok(buildEvents.some(e=>e.includes(original.phpWasm.browserVersion)));
			if(pass==="first")
{packages[route]=rec.packages.zend;members[route]=r.packet.members;}
			else
{assert.deepEqual(packages[route],rec.packages.zend);assert.deepEqual(members[route],r.packet.members);}
}
		originals[pass]={report: hash(report),tap: sha256(await readFile(join(base,"run.tap")))};
}
	assert.notEqual(c.rows[0].receipt,c.rows[1].receipt);assert.notEqual(packages[routes[0]].archives.component,packages[routes[1]].archives.component);
	assert.deepEqual(members[routes[0]],members[routes[1]]);clean();
	const compact={...c,schemaVersion: 1,scope: unified?"successor-installed-php-wasm-packet-fields":"installed-php-wasm-packet-fields",source: sha256(source),originals,packages,comparison,log: sha256(log),hosted: {run: run.id,attempt: 1,job: job.id,conclusion: job.conclusion,upload: a.id,digest: a.digest,bytes: a.size_in_bytes}};
	if(unified)compact.embedded=await originalPhpEmbeddedResults(suite,join(root,"first"),join(root,"second"));
	zendPacketKeys(compact,id,unified?lane:undefined);await writeFile(output,canonicalJson(compact),{flag: "wx"});console.log(suite+" original archive: "+hash(compact));
});
