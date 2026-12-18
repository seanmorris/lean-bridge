/** @file Verify the two original clean builds per ABI and reinstall the wheels with both local interpreters. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fetchCandidateTrialOrigin} from "./lib/candidate-trial-origin.mjs";
import {pythonWorkerSpec,replayPythonWorkerArchive} from "./lib/candidate-python-worker-replay.mjs";
import {repairedPythonWorkerSpec} from "./lib/repaired-python-worker-origin.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {repairedPythonWorkerPositions} from "./lib/repaired-python-worker-installs.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",rehearse=args[0]==="--rehearse-repair";
if(repair||rehearse)args.shift();
const [run,job,out,saved,...extra]=args;
assert.ok(/^\d+$/u.test(run)&&/^\d+$/u.test(job)&&out&&!extra.length,"Expected: <run> <job> <new receipt> [original ZIP]");
const py={"311": process.env.PY311,"312": process.env.PY312};
assert.ok(Object.values(py).every(p=>p?.startsWith("/")),"Set PY311 and PY312 to absolute CPython interpreter paths.");
const spec=repair?repairedPythonWorkerSpec:pythonWorkerSpec,origin=fetchCandidateTrialOrigin(spec,{run: Number(run),job: Number(job)}),a=origin.uploads.wheels;
assert.deepEqual([a.workflow_run.head_branch,a.workflow_run.repository_id],[spec.tag+spec.verifier,a.workflow_run.head_repository_id]);
const opts=repair?{product: workshopPackageProduct,verifier: spec.verifier}:{rehearse};
const replay=await withBoundedCandidateArchive(a,saved,144,root=>replayPythonWorkerArchive(root,origin,(revision,path)=>execFileSync("git",["show",revision+":"+path]),py,opts));
const bytes=canonicalJson({...replay,hosted: {...origin.hosted,artifact: a.id,zip: a.digest,bytes: a.size_in_bytes},log: origin.log});
if(repair)await repairedPythonWorkerPositions(JSON.parse(bytes));
await writeFile(out,bytes,{flag: "wx"});console.log("Verified independent wheel builds and pip consumers for both CPython ABIs: "+sha256(bytes));
