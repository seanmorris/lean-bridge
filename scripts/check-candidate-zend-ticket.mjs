/** @file Compare four independent release directories and their named-install witnesses. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile,realpath,stat,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {readClosedPackageTarGz} from "../tests/helpers/closed-package-tar.mjs";
import {checkTicketExchangePositions} from "../tests/helpers/staged-quote-project.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkTicketReport,ticketTrees} from "./lib/candidate-zend-ticket-reports.mjs";

const [dest,...args]=process.argv.slice(2);assert.ok(dest && args.length===8,"OUT then four RELEASE REPORT pairs: ordinary twice, reviewed twice");
const callerRoot=new URL("../tests/fixtures/candidate-zend-ticket/",import.meta.url);
const caller=sha256(await readFile(new URL("consumer.php",callerRoot))),driver=sha256(await readFile(new URL("installed.mjs",callerRoot)));
const seen=new Set(),reportInodes=new Set(),routes={};
/**
 * Reject reuse of the same underlying file as a second build or consumer.
 *
 * @param path - Verified receipt, archive or report path.
 * @param group - Device and inode pairs already seen in this comparison.
 */
async function independent(path,group)
{
	const s=await stat(path);assert.ok(s.isFile());const key=s.dev+":"+s.ino;
	assert.ok(!group.has(key),"builds and consumers must be independently located: "+path);group.add(key);
}
for(const route of ["ordinary","reviewed"])
{
	let first;
	for(let pass=0;pass<2;pass++)
	{
		const root=await realpath(args.shift()),reportPath=await realpath(args.shift()),path=join(root,"package-set-receipt.json");
		await independent(path,seen);await independent(reportPath,reportInodes);
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: path});
		assert.equal(receipt.source.treeSha256,ticketTrees[route]);
		const archives={},bytes={};
		for(const p of receipt.packages)
		{
			assert.deepEqual([p.target,p.profile,p.artifacts.length],["php-wasm","php-wasm-copied-v1",1]);
			const [a]=p.artifacts,file=join(root,a.path);await independent(file,seen);
			assert.ok(!Object.hasOwn(archives,p.role));bytes[p.role]=await readFile(file);archives[p.role]=sha256(bytes[p.role]);
			assert.deepEqual([archives[p.role],bytes[p.role].length],[a.sha256,a.bytes]);
		}
		assert.deepEqual(Object.keys(archives).sort(),["api","component","runtime"]);
		const roles=Object.fromEntries(receipt.packages.map(p=>[p.role,p]));
		const dep=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
		assert.deepEqual(roles.component.requires,[dep(roles.runtime)]);
		assert.deepEqual(roles.api.requires,[dep(roles.component),dep(roles.runtime)]);
		assert.deepEqual(roles.runtime.requires,[]);
		const packed=readClosedPackageTarGz(bytes.component,{root: "package",maxInput: 24<<20,maxBytes: 72<<20});
		const modelBytes=packed.get("compiled/model.json"),model=JSON.parse(modelBytes);
		const component=JSON.parse(packed.get("compiled/php-wasm-component.json"));
		const ident=model.sourceIdentity,ir=JSON.parse(packed.get("compiled/binding-ir.json"));
		checkTicketExchangePositions(ir);assert.deepEqual(model.bindingIr,ir);
		assert.deepEqual([model.schemaVersion,model.pointerBits,model.profile],[7,32,"php-wasm-copied-v1"]);
		assert.equal(ident.leanCommit,"f3b06c705e6c85f5314019d5d3baab0fec5b580c");
		assert.equal(ident.sourceTreeSha256,ticketTrees[route]);
		assert.deepEqual(ident.modules.map(m=>m.module),["Owned"]);
		assert.equal(ident.modules[0].source.sha256,"fdb8e52e99f89ccd512c93d60c3d37f1aefe75c66454e55cb6ceb345db655d92");
		assert.equal(ident.reviewedBindingIr?.sourceSha256??null,route==="ordinary"?null:"76a1c0991918e86e8b4d81760a71306c10ace3d322b0af22c6b4290d0e7c2241");
		assert.equal(sha256(modelBytes),component.modelSha256);
		assert.equal(sha256(packed.get("compiled/"+component.library)),component.wasmLibrary.sha256);
		assert.deepEqual(receipt.profiles,[{id: model.profile,bindingIrSha256: component.bindingIrSha256,runtimeIdentity: component.runtimeIdentity}]);
		for(const p of receipt.packages)assert.equal(p.runtimeIdentity,component.runtimeIdentity);
		const q=JSON.parse(await readFile(reportPath));
		const npmIntegrity=Object.fromEntries(["component","runtime"].map(k=>[k,"sha512-"+createHash("sha512").update(bytes[k]).digest("base64")]));
		const fact={route,receipt: result.receiptSha256,archives,caller,driver,npmIntegrity,apiSha1: createHash("sha1").update(bytes.api).digest("hex")};
		checkTicketReport(q,fact);
		if(first)
		{
			assert.deepEqual(q,first.q,"relocated observations and receipts must match");
			for(const role of Object.keys(bytes))assert.ok(bytes[role].equals(first.bytes[role]),role+" changed on relocation");
		}else first={q,bytes};
	}
	const q=first.q;routes[route]={tree: q.tree,receipt: q.receipt,archives: q.archives,npm: q.npm,composer: q.composer,report: sha256(canonicalJson(q))};
}
const {ordinary: a,reviewed: b}=routes;
assert.equal(a.archives.runtime,b.archives.runtime);
for(const k of ["component","api"])assert.notEqual(a.archives[k],b.archives[k]);
assert.notEqual(a.receipt,b.receipt);
await writeFile(resolve(dest),canonicalJson({scope: "direct-php-wasm-ticket",candidate: corpusCandidate,caller,driver,builds: 4,executions: 64,routes}),{flag: "wx"});
console.log("4 independent builds, 64 named PHP-Wasm Ticket arrangements; both routes reproducible.");
