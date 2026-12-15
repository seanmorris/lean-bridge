/** @file Verify the actual hosted reinstall before writing any receipt; never overwrite a previous one. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {envelopeReinstall,envelopeReinstallReceipt,envelopeReinstallSpec,envelopeReinstallVerification} from "./lib/candidate-perl-envelope-origin.mjs";
import {verifyPerlEnvelopeReceipt} from "./lib/candidate-perl-envelope-receipt.mjs";
const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const origin=fetchCandidateTrialOrigin(envelopeReinstallSpec,envelopeReinstall),a=origin.uploads.receipt;
assert.deepEqual({...envelopeReinstall,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest,log: origin.log},envelopeReinstallVerification);
assert.equal(origin.comparison,envelopeReinstallReceipt);
const raw=await withBoundedCandidateArchive(a,null,8,async root=>{
	assert.deepEqual(await readdir(root),["receipt.json"]);const b=await readFile(join(root,"receipt.json")),r=JSON.parse(b);
	assert.equal(b.toString(),canonicalJson(r));assert.equal(sha256(b),origin.comparison);
	assert.deepEqual(verifyPerlEnvelopeReceipt(r),["perl/recursive/ordinary-source/field","perl/recursive/reviewed-ir/field"]);return b;
});
if(dest!=="--inspect")await writeFile(dest,raw,{flag: "wx"});
console.log(JSON.stringify({...envelopeReinstall,artifact: a.id,bytes: a.size_in_bytes,zip: a.digest,log: origin.log,receipt: sha256(raw)}));
