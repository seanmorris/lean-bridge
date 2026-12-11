/** @file Replay stock recursive Wasmtime observations from the original hosted job without executing uploaded binaries. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,mkdtemp,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {singleSuccessorUpload} from "./lib/successor-one-upload.mjs";
import {recursiveWitProduct} from "./lib/successor-wit-recursive-sdk.mjs";
import {recursiveWitLane as lane,replayRecursiveWitUpload,verifiedRecursiveWitPositions} from "./lib/successor-recursive-wit-upload.mjs";

const [out,zip,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length,"Expected new receipt path and optionally original ZIP");
const dest=resolve(out),saved=zip&&resolve(zip),repo=fileURLToPath(new URL("..",import.meta.url)),prev=process.cwd();
const {a,events,log}=singleSuccessorUpload(lane),read=(rev,p)=>execFileSync("git",["-C",repo,"show",rev+":"+p]);
const work=await mkdtemp(join(tmpdir(),"recursive-wit-inputs-"));let checked;
try
{
	for(const p of ["docs/publish/wit-wasi.md","docs/consume/wit-wasi.md","tests/fixtures/onboarding/structured-callables/Structured.lean","tests/fixtures/structured-callable-consumers/wit-aliases.lean","tests/fixtures/structured-callable-consumers/wit-recursive-typed.c"])
	{await mkdir(dirname(join(work,p)),{recursive: true});await writeFile(join(work,p),read(recursiveWitProduct,p),{flag: "wx"});}
	process.chdir(work);checked=await withBoundedCandidateArchive(a,saved,lane.maxMiB,root=>replayRecursiveWitUpload(root,events,read));
}
finally
{process.chdir(prev);await rm(work,{recursive: true,force: true});}
const hosted={run: lane.run,job: lane.job,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)};
const result={scope: "successor-stock-recursive-wit",hosted,...checked};await verifiedRecursiveWitPositions(result);
await writeFile(dest,canonicalJson(result),{flag: "wx"});console.log("Verified 12 recursive and nested-alias deployments; no recursive record field credited");
