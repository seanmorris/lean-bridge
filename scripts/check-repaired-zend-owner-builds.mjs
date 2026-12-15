/** @file Reopen the exact original test output, not summary counters produced by the workflow. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {compareZendOwnerBuilds,summarizeZendOwners,zendOwnerBuildControl} from "./lib/repaired-zend-owner-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [checkout,tapPath,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const kit=await realpath(checkout),git=(...a)=>execFileSync("git",a,{cwd: kit});
assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const root=join(kit,"build/owned-checked-record-php-wasm"),tap=await readFile(tapPath),lines=tap.toString().split(/\r?\n/u);assert.equal(lines[0],"TAP version 13");
for(const line of ["1..5","# tests 5","# pass 5","# fail 0","# cancelled 0","# skipped 0"])assert.equal(lines.filter(v=>v===line).length,1);
assert.ok(!lines.some(v=>/^not ok\b/u.test(v)));const docBytes=await readFile(join(root,"packages.json")),doc=JSON.parse(docBytes);
assert.equal(docBytes.toString(),canonicalJson(doc));assert.deepEqual([doc.schemaVersion,doc.profile],[1,"installed-owned-checked-record-php-wasm"]);
const old=await zendOwnerBuildControl(),rows=summarizeZendOwners(doc,true);compareZendOwnerBuilds(old.rows,rows);
for(const report of doc.reports)
{const {mode,observations}=report;
	const raw=await readFile(join(root,mode+".json"));assert.equal(raw.toString(),canonicalJson(report));
	for(const o of observations)
	{const author=o.reviewed?"reviewed":"ordinary",route=author+"-"+mode;
		for(const kind of ["primary","peer"])
		{
			const f=join(root,"evidence",mode,author,kind==="primary"?"handoff":"checked-peer-handoff","package-set-receipt.json");
			const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: f});assert.deepEqual(receipt,rows[route][kind].receipt);
			assert.equal(result.receiptSha256,sha256(canonicalJson(receipt)));console.log(route,kind,"verified handoff",result.receiptSha256);
		}
	}
}
const verifier=process.env.GITHUB_SHA;assert.match(verifier,/^[a-f0-9]{40}$/u);assert.equal(process.env.GITHUB_REF_NAME,"ci/vo1224-repaired-zend-owners/"+verifier);
const comparison={scope: "repaired-installed-zend-owned-records",product: workshopPackageProduct,verifier,report: sha256(docBytes),tap: sha256(tap),rows};
await writeFile(dest,canonicalJson(comparison),{flag: "wx"});console.log("Verified PHP-Wasm owned builds and application calls",sha256(canonicalJson(comparison)));
