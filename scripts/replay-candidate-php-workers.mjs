/** @file Reopen all five original uploads; optional stock installations run only in the separate offline container. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativeArtifactPaths} from "../src/build/native-artifacts.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {phpWorkerSources} from "./lib/candidate-php-worker-contract.mjs";
import {phpWorkerArchive} from "./lib/candidate-php-worker-archive.mjs";
import {checkPhpWorkerAuthor} from "./lib/candidate-php-worker-author.mjs";
import {checkPhpWorkerControl,phpWorkerInstall,phpWorkerLane,repairedPhpWorkerLane} from "./lib/candidate-php-worker-replay.mjs";
import {phpWorkerCaller} from "./lib/candidate-php-worker-contract.mjs";
import {reinstallPhpWorker} from "./lib/repaired-php-worker-install.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const args=process.argv.slice(2),repair=args[0]==="--repair",install=repair||args[0]==="--install-control";if(install)args.shift();
const lane=repair?repairedPhpWorkerLane(Number(args.shift()),Number(args.shift())):phpWorkerLane;
const [checkout,out,...extra]=args;assert.ok(checkout&&out&&!extra.length,"Expected the frozen candidate checkout and an unused output filename");
const product=repair?workshopPackageProduct:corpusCandidate,installs={},cache=install?await realpath(process.env.LEAN_BRIDGE_PHP_SCHEDULER_CACHE):null;
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd}),get=p=>git("show",product+":"+p);
assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const {inspectLeanProject}=await import(pathToFileURL(join(cwd,"src/analyze/lean-project.mjs")));
const pins=phpWorkerSources(get);
const {uploads,pins: uploadPins,events,log}=callbackUploads(lane,k=>k==="control"?"Retain original test reports and installation comparisons":"Retain "+k.replace("-"," ")+" Composer handoff");
const json=async path=>{const b=await readFile(path),x=JSON.parse(b);assert.equal(b.toString(),canonicalJson(x));return x;};
const {c,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const c=await json(join(root,"comparison.json")),originals={},taps={},files=["comparison.json"];
	for(const pass of ["first","second"])
{
		const p=pass+".tap";files.push(p);taps[pass]=await readFile(join(root,p));
		for(const route of ["ordinary","reviewed"])
{const k=pass+"-"+route,n=k+"-original.json";files.push(n);originals[k]=await json(join(root,n));}
}
	assert.deepEqual(await nativeArtifactPaths(root),files.sort());
	return {c,comparison: checkPhpWorkerControl(c,pins,originals,taps,events,lane)};
});
for(const t of c.trials)for(const route of ["ordinary","reviewed"])
{
	const k=t.pass+"-"+route;
	await withBoundedCandidateArchive(uploads[k],null,165,async root=>{
		const p=await phpWorkerArchive(root,route);assert.deepEqual(p,t.packs[route]);
		const tree=await checkPhpWorkerAuthor(route,await readFile(join(root,"binding-ir.json")),await json(join(root,"host-export-evidence.json")),get,inspectLeanProject);assert.equal(tree,p.tree);
		assert.deepEqual(await nativeArtifactPaths(root),[p.archive.path,"binding-ir.json","host-export-evidence.json","package-set-receipt.json","package-set-receipt.json.sha256"].sort());
		const dist=createHash("sha1").update(await readFile(join(root,p.archive.path))).digest("hex");
		phpWorkerInstall(t.runs[route],p,c.tools.php,dist);
		if(repair)
{const b=c.captures.find(v=>v.pass===t.pass).builds.find(v=>v.route===route);assert.equal(b.binding,(await json(join(root,"package-set-receipt.json"))).profiles[0].bindingIrSha256);}
		if(install&&t.pass==="first")installs[route]=await reinstallPhpWorker(join(root,p.archive.path),get(phpWorkerCaller),p,t.runs[route].original,cache);
	});console.log("Verified original "+k+" native PHP package, installed caller and scheduler lock");
}
const record={...c,scope: "installed-composer-workers",comparison,hosted: {run: lane.run,job: lane.job,attempt: 1,uploads: uploadPins},log: sha256(log)};
if(install&&!repair)assert.equal(sha256(canonicalJson(record)),"a20e90490b67180c781f89b124e9a720699beb67f1410fc61c28aeaee05d6671");
const compact=canonicalJson(install?{...record,scope: repair?"repaired-composer-workers":"historical-composer-worker-installer-control",installs}:record);
await writeFile(out,compact,{flag: "wx"});console.log("Verified native PHP worker receipt "+sha256(compact));
