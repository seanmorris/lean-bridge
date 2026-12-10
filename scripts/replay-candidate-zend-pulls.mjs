/** @file Reconcile four disjoint PHP-Wasm builds and their installed callers without awarding a passing cell. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkPullsReview,comparePullsLibraries,pullsBinding,pullsReviewSha,pullsSource,pullsTrace} from "./lib/candidate-zend-pulls-check.mjs";

const [input,output,...extra]=process.argv.slice(2);
assert.ok(input && output && !extra.length);
const base=await realpath(input), local=name=>readFile(new URL("../tests/fixtures/candidate-zend-pulls/"+name,import.meta.url));
const review=await local("public.binding-ir.json"),api=checkPullsReview(review);
const clients={
	driver: sha256(await local("installed.mjs"))
	, program: sha256(await local("consumer.php"))
	, node: sha256(await readFile(new URL("../tests/fixtures/php-wasm-sync-io-probe/installed-node.mjs",import.meta.url)))
};
const report={
	candidate: corpusCandidate
	, scope: "local installed behavior; nonreproducible npm component; no matrix credit"
	, review: pullsReviewSha
	, binding: pullsBinding
	, clients
	, trace: pullsTrace
	, routes: {}
};
const configurations=["Node","Chromium"].flatMap(host=>["composer","embedded"].flatMap(mode=>["lazy","startup"].flatMap(loading=>
	[false,true].map(strict=>[host,mode,loading,strict].join("/"))))).sort();
const roles=["api","component","runtime"];
for(const route of ["ordinary-source","reviewed-ir"])
{
	const builds=[],libs=[],maps=[];
	for(const pass of ["a","b"])
	{
		const dir=join(base,pass+"-"+route),root=join(dir,"release");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"package-set-receipt.json")});
		assert.equal(receipt.source.treeSha256,pullsSource[route]);
		assert.deepEqual(receipt.profiles.map(p=>[p.id,p.bindingIrSha256]),[["php-wasm-sync-io-v1",pullsBinding]]);
		const logs=await readFile(join(dir,"client.json")),caller=JSON.parse(logs);
		assert.equal(caller.candidate,corpusCandidate);assert.equal(caller.receipt,result.receiptSha256);
		assert.deepEqual(caller.client,clients);
		const packages=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
		assert.deepEqual(Object.keys(packages).sort(),roles);
		const hashes=Object.fromEntries(roles.map(r=>[r,packages[r].artifacts[0].sha256]));
		assert.deepEqual(caller.archives,Object.fromEntries(roles.map(r=>[packages[r].name,hashes[r]])));
		assert.deepEqual(caller.checked,{"@lean-bridge/php-wasm-copied-runtime": 22,"lean-bridge/ledger": 17,"php-wasm-ledger": 51});
		assert.deepEqual(caller.runs.map(x=>[x.host,x.mode,x.loading,x.strict].join("/")).sort(),configurations);
		for(const x of caller.runs) assert.deepEqual(x.result,pullsTrace);
		const bytes=await readFile(join(root,packages.component.artifacts[0].path));
		const files=readClosedPackageTarGz(bytes,{root: "package"});
		const artifacts=JSON.parse(files.get("compiled/artifacts.json"));
		assert.equal(artifacts.review,route==="reviewed-ir"?review.toString():null);
		assert.deepEqual(JSON.parse(files.get("compiled/io/binding-ir.json")),api);
		const io=JSON.parse(files.get("compiled/io/io-receipt.json"));
		assert.deepEqual(io,artifacts.io);assert.equal(io.bindingIrSha256,pullsBinding);
		assert.equal(io.runtimeIdentity,receipt.profiles[0].runtimeIdentity);assert.match(io.library,/^php8\.4-lb_wasm_io_[0-9a-f]{64}\.so$/u);
		const lib=files.get("compiled/io/"+io.library);assert.equal(sha256(lib),io.librarySha256);
		builds.push({pass,packageSet: result.receiptSha256,archives: hashes,extension: io.librarySha256,consumerReport: sha256(logs)});
		libs.push(lib);maps.push(files);
	}
	for(const role of ["api","runtime"]) assert.equal(builds[0].archives[role],builds[1].archives[role]);
	assert.notEqual(builds[0].archives.component,builds[1].archives.component);
	assert.deepEqual([...maps[0].keys()].sort(),[...maps[1].keys()].sort());
	const changed=[...maps[0]].filter(([name,bytes])=>!maps[1].get(name).equals(bytes)).map(([name])=>name).sort();
	assert.equal(changed.length,3);assert.deepEqual(changed.slice(0,2),["compiled/artifacts.json","compiled/io/io-receipt.json"]);
	assert.equal(changed[2],"compiled/io/"+JSON.parse(maps[0].get(changed[1])).library);
	for(const path of changed.slice(0,2))
	{
		const docs=maps.map(m=>JSON.parse(m.get(path)));
		for(const doc of docs) delete (path===changed[0]?doc.io:doc).librarySha256;
		assert.deepEqual(docs[0],docs[1]);
	}
	report.routes[route]={source: pullsSource[route],builds,configurations,changed,header: comparePullsLibraries(...libs)};
}
await writeFile(output,canonicalJson(report),{flag: "wx"});
console.log("Verified 64 public executions; both npm components differ between clean builds.");
