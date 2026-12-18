/** @file Run fresh alias boundaries from both retained collections of repaired prebuilt packages; no Lean build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {hashBindingIr} from "../src/binding-ir/canonical.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portableRecursiveContract} from "./lib/candidate-portable-recursive.mjs";
import {repairedRecursiveReceiptPositions} from "./lib/repaired-portable-recursive-receipt.mjs";
import {reinstallPortableCheckedRoute} from "./lib/successor-portable-checked-replay.mjs";
import {repairedPortableAliasCases} from "./lib/repaired-portable-alias.mjs";

const [checkout,out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length);const cwd=await realpath(checkout);
const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/portable-recursive.json",import.meta.url)),p=JSON.parse(raw);
assert.equal(sha256(raw),"2b7a4195565515438801bf9a1e28f10f8482159bec8c99e843df13a3a1b9dac0");repairedRecursiveReceiptPositions(p);
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}),clean=()=>{assert.equal(git("rev-parse","HEAD").trim(),p.candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");};clean();
const record={scope: "repaired-installed-alias-callbacks",product: p.candidate,parent: sha256(raw),routes: {}};
for(const row of p.routes)
{
	const route=row.route,u=p.hosted.uploads[route],a=JSON.parse(corpusApi("artifacts/"+u.id));
	assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.digest,a.size_in_bytes,a.expired],[u.id,p.hosted.run,p.verifier,u.digest,u.bytes,false]);
	record.routes[route]=await withBoundedCandidateArchive(a,null,205,async root=>{
		const mb=await readFile(join(root,"model.json")),model=JSON.parse(mb);
		assert.deepEqual([sha256(mb),hashBindingIr(model.bindingIr),sha256(await readFile(join(root,"comparison.json")))],[row.model,row.binding,row.comparison]);
		assert.deepEqual(portableRecursiveContract(model.bindingIr),row.contract);
		const {result,receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(root,"handoff/package-set-receipt.json")});
		assert.deepEqual([result.receiptSha256,receipt.source.treeSha256,receipt.packages.map(v=>v.artifacts)],[row.receipt,row.tree,row.archives]);
		const runs=await reinstallPortableCheckedRoute({cwd,root,suite: "recursive-alias",row});
		return {archiveSet: row.receipt,upload: u,binding: row.binding,aliases: row.contract.aliases,runs};
	});console.log(route+": named wheels, gem and crate passed alias controls");
}
clean();record.positions=repairedPortableAliasCases(raw,record);await writeFile(resolve(out),canonicalJson(record),{flag: "wx"});console.log(record.positions.length+" installed alias positions");
