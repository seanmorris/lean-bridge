/** @file Recover the browser profiles omitted by compact parent receipts and bind all six guarded replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {npmSignatureSuites,signatureLane} from "./lib/successor-npm-signature-origin.mjs";
import {checkStockSignatureAudit} from "./lib/stock-npm-signature-audit.mjs";

const [root,out,...extra]=process.argv.slice(2),reports={},supplement={};
assert.ok(out&&!extra.length);
const raw=await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-signatures.json",import.meta.url));
assert.equal(sha256(raw),"2be5f79d97c2efcb92d701a4f0b1c57fa443e5f20c3ce8f8efa00b36b122f4f5");
const {suites}=JSON.parse(raw);
for(const suite of [...npmSignatureSuites,"structural-subtype"])
{
	const bytes=await readFile(join(root,"sig-"+suite+".json"));
	reports[suite]=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(reports[suite]));
	const r=suites[suite];if(!r?.rows)continue;
	const h=r.hosted,lane=signatureLane(suite,h.run,h.job,true);
	const a=JSON.parse(corpusApi("artifacts/"+h.upload));
	assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.expired,a.size_in_bytes,a.digest],[h.upload,h.run,r.verifier,false,h.bytes,h.digest]);
	supplement[suite]=await withBoundedCandidateArchive(a,null,lane.maxMiB,async folder=>{
		const comparison=await readFile(join(folder,"comparison.json"));
		assert.equal(sha256(comparison),r.comparison);
		const {routes}=JSON.parse(comparison);
		return Object.fromEntries(r.rows.map(({route})=>[route,routes[route].consumers]));
	});
}
const receipt={reports,supplement};
await checkStockSignatureAudit(receipt);
const bytes=gzipSync(canonicalJson(receipt),{level: 9});
await writeFile(out,bytes,{flag: "wx"});
console.log("Verified six guarded signature suites",bytes.length,sha256(bytes));
