/** @file Replay both hosted clients and inspect the actual npm/Composer APIs. Does not qualify stock installs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {replayOwnedCheckedRecordHostedOutput,replayRepairedZendOwnerHostedOutput} from "../tests/helpers/owned-checked-record-hosted-output.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {ownedPhpWasmAllPositions} from "./lib/candidate-owned-php-wasm-positions.mjs";
import {deriveOwnedPhpWasmShapes} from "./lib/candidate-owned-php-wasm-shapes.mjs";
import {deriveOwnedPhpWasmProof} from "./lib/candidate-owned-php-wasm-proof.mjs";
import {compareZendOwnerBuilds,summarizeZendOwners,zendOwnerBuildControl,zendOwnerOrigin} from "./lib/repaired-zend-owner-builds.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {zendOwnerUpload} from "./lib/zend-owner-upload.mjs";
import {compareZendOwnerSites} from "./lib/zend-owner-sites.mjs";

const [mode,checkout,output,...args]=process.argv.slice(2),repair=mode==="--repair";
assert.ok(output&&(repair?args.length===2:mode==="--control"&&args.length===1),
	"Expected --control CHECKOUT OUTPUT_FILE ORIGINAL_ZIP or --repair CHECKOUT OUTPUT_FILE RUN JOB");
const product=repair?workshopPackageProduct:zendOwnerOrigin.candidate,kit=await realpath(checkout);
const git=(...args)=>execFileSync("git",args,{cwd: kit,maxBuffer: 64<<20});
assert.equal(git("rev-parse","HEAD").toString().trim(),product);
assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const original=path=>git("show",product+":"+path),control=await zendOwnerBuildControl();
const old=async suffix=>readFile(new URL("../docs/evidence/candidate-226b7fe8/owned-php-wasm"+suffix+".json",import.meta.url));
const historical=await old("");assert.equal(sha256(historical),zendOwnerOrigin.receipt);
const {a,h}=zendOwnerUpload(repair,...args),saved=repair?(process.env.LEAN_BRIDGE_ZEND_OWNER_ZIP??null):await realpath(args[0]);
// Producer-module replay resolves relative paths inside the exact checkout.
const destination=resolve(output);
process.chdir(kit);
await withBoundedCandidateArchive(a,saved,160,async root=>{
	const base=join(root,"owned-checked-record-php-wasm"),raw=await readFile(join(base,"packages.json"));
	const doc=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(doc));const rows=summarizeZendOwners(doc,repair);
	let comparison=null,producer;
	if(repair)
{
		compareZendOwnerBuilds(control.rows,rows);
		comparison={
			scope: "repaired-installed-zend-owned-records"
			, product
			, verifier: h.verifier
			, report: sha256(raw)
			, tap: sha256(await readFile(join(root,"zend-owners.tap"))),rows};
		producer=await replayRepairedZendOwnerHostedOutput(root,product,original,comparison);
}else
{
		assert.deepEqual(rows,control.rows);assert.equal(sha256(raw),zendOwnerOrigin.report);
		producer=await replayOwnedCheckedRecordHostedOutput("php-wasm",root,product,original);
}
	const accepted={schemaVersion: 1,scope: "php-wasm-owned-checked-records",candidate: product,hosted: repair?h:JSON.parse(historical).hosted,producer};
	const shapes=deriveOwnedPhpWasmShapes(accepted,raw,original);
	const proof=await deriveOwnedPhpWasmProof(accepted,shapes,original("tests/fixtures/onboarding/owned-checked-records/OwnedCheckedRecords.lean"),
		p=>readFile(join(base,p)),original("tests/fixtures/structured-types/owned-checked-record-php-wasm.php"));
	const baseline=[historical,await old("-shapes"),await old("-proof")];
	assert.equal(new Set(ownedPhpWasmAllPositions(...baseline,zendOwnerOrigin)).size,24);
	compareZendOwnerSites({accepted: JSON.parse(baseline[0]),shapes: JSON.parse(baseline[1]),proof: JSON.parse(baseline[2])},{accepted,shapes,proof},rows);
	if(!repair)for(const [i,v] of [accepted,shapes,proof].entries())assert.deepEqual(Buffer.from(canonicalJson(v)),baseline[i]);
	const result=canonicalJson({scope: "replayed-zend-owner-sites",product,origin: h,comparison: comparison&&sha256(canonicalJson(comparison)),accepted,shapes,proof});
	await writeFile(destination,result,{flag: "wx"});console.log(mode,producer.routes.length,"routes; receipt",sha256(result));
});
