/** @file Exercise the new Composer installer against an authenticated earlier package, without building Lean. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {composerInputs} from "./lib/repaired-composer-inputs.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";

const [product,slug,dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);const target=resolve(dest);
const bytes=await readFile(new URL("../docs/evidence/successor-c601940/native-php-corpus-hosted.json",import.meta.url));
assert.equal(sha256(bytes),"6432a6ca60374f5ef5476c80b9f337732c5291f1294dc4aca670e07f421ec036");
const old=JSON.parse(bytes).suites[slug],cwd=await realpath(product);process.chdir(cwd);const {clients,identity}=await composerInputs(cwd,slug);
const a=JSON.parse(corpusApi("artifacts/"+old.hosted.upload));assert.deepEqual([a.id,a.workflow_run.id,a.expired,a.size_in_bytes,a.digest],[old.hosted.upload,old.run,false,old.hosted.bytes,old.hosted.digest]);
const routes=await withBoundedCandidateArchive(a,null,180,async root=>{
	const raw=await readFile(join(root,"first/report.json"));assert.equal(sha256(raw),old.originals.first.report);
	const comparison=await readFile(join(root,"comparison.json"));assert.equal(sha256(comparison),old.comparison);
	assert.deepEqual(JSON.parse(comparison).rows,old.rows);const reports=JSON.parse(raw).reports,results={};
	for(const [i,row] of old.rows.entries())
	{
		const r=reports[i];assert.equal(r.path,row.path);const original=(r.installation??r).php;
		results[row.path]=await reinstallComposer(row,join(root,"first",row.path,"handoff",row.archive.path),clients[row.path],original);
	}
	return results;
});
const result=canonicalJson({scope: "historical-composer-install-control",product: old.candidate,suite: old.suite,upload: a.id,identity,routes});
await writeFile(target,result,{flag: "wx"});console.log(old.suite+": historical installed and relocated weak/strict calls matched on both routes: "+sha256(result));
