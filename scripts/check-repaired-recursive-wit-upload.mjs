/** @file Reproduce authenticated author builds and independently exercise both installed Wasmtime SDKs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {recursiveConsumerImage,reinstallRecursiveConsumers} from "./lib/repaired-recursive-wit-consumer.mjs";
import {checkRepairedRecursiveWit} from "./lib/repaired-recursive-wit-inventory.mjs";
import {recursiveWitLane,repairedRecursiveWitLane,replayRecursiveWitUpload,verifiedRecursiveWitPositions} from "./lib/successor-recursive-wit-upload.mjs";

const args=process.argv.slice(2),control=args[0]==="--control";if(control)args.shift();
const [out,zip,...extra]=args;assert.ok(out&&!extra.length);const dest=resolve(out),saved=zip&&resolve(zip);
const lane=control?recursiveWitLane:repairedRecursiveWitLane,{a,events,log}=singleSuccessorUpload(lane);
const repo=fileURLToPath(new URL("..",import.meta.url)),read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const ref=await readFile(join(repo,"docs/evidence/successor-c601940/wit-recursive-sdk-hosted.json"));assert.equal(sha256(ref),"57402d96bad8d891c76323d4a92ee2af726acc9d19454dcfc8ca1cf5003856e3");
const old=JSON.parse(ref);await verifiedRecursiveWitPositions(old);
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const work=await mkdtemp(join(tmpdir(),"recursive-wit-inputs-")),prev=process.cwd();let result;
try
{
	for(const p of ["docs/publish/wit-wasi.md","docs/consume/wit-wasi.md","tests/fixtures/onboarding/structured-callables/Structured.lean","tests/fixtures/structured-callable-consumers/wit-aliases.lean","tests/fixtures/structured-callable-consumers/wit-recursive-typed.c"])
	{
		await mkdir(dirname(join(work,p)),{recursive: true});await writeFile(join(work,p),read(lane.artifactProduct,p),{flag: "wx"});
	}
	process.chdir(work);
	result=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
		const checked=await replayRecursiveWitUpload(root,events,read,!control);
		if(control)assert.deepEqual({scope: "successor-stock-recursive-wit",hosted,...checked},old);
		const installs=await reinstallRecursiveConsumers(root,checked.rows);
		const receipt={scope: control?"historical-recursive-wit-installer-control":"repaired-installed-recursive-wit",hosted,...checked,installs,image: recursiveConsumerImage};
		if(!control)await checkRepairedRecursiveWit(receipt,old,new Set());return receipt;
	});
}finally
{process.chdir(prev);await rm(work,{recursive: true});}
await writeFile(dest,canonicalJson(result),{flag: "wx"});console.log("Verified both recursive WIT archives:",control?"historical installer control":result.positions.length+" repaired positions");
