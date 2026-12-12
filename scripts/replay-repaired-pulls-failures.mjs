/** @file Replay both repaired Pulls uploads, or rehearse one build without qualifying a release. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {diagnosticBytes} from "./lib/candidate-ledger-fault-contract.mjs";
import {repairedSyncGapJob,repairedSyncGapProducer,originalNpmGapRelease} from "./lib/candidate-npm-gap-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {runPullsFailures} from "./lib/repaired-pulls-failure-clients.mjs";
import {pullsFailurePositions} from "./lib/repaired-pulls-failure-inventory.mjs";
const [mode,checkout,out,dir,route,...rest]=process.argv.slice(2),control=mode==="--one-build";
assert.ok(out&&!rest.length&&(control?dir&&["ordinary","reviewed"].includes(route):mode==="--repair"&&!dir&&!route));
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const scratch=await mkdtemp(join(tmpdir(),"lb-pulls-diagnostic-")),fault=join(scratch,"fault.wasm");let receipt;
try
{
	const bytes=await diagnosticBytes(git("show",workshopPackageProduct+":tests/fixtures/javascript-wasm-callback-io/fault.c"));await writeFile(fault,bytes,{flag: "wx"});
	if(control)receipt={scope: "single-build-pulls-failure-control",row: await runPullsFailures(dir,cwd,route,fault)};
	else
	{
		const {a,log,events}=originalNpmGapRelease("Pulls",repairedSyncGapJob);
		const rows=await withBoundedCandidateArchive(a,null,80,async root=>{
			const raw=await readFile(join(root,"builds.json")),builds=JSON.parse(raw),rows=[];
			assert.deepEqual([builds.candidate,builds.verifier,builds.scope],[workshopPackageProduct,repairedSyncGapProducer,"twice-built-npm-Pulls"]);assert.equal(events.filter(e=>e==="Pulls exact releases "+sha256(raw)).length,1);
			assert.deepEqual(builds.rows.map(r=>r.route),["ordinary","reviewed"]);
			for(const expected of builds.rows)for(const pass of ["first","second"])
			{
				const row=await runPullsFailures(join(root,"Pulls",expected.route,pass),cwd,expected.route,fault);
				assert.deepEqual(row.build,expected);rows.push({pass,...row});console.log(expected.route,pass,"all five typed and terminal failure clients passed");
			}
			return rows;
		});
		receipt={scope: "reinstalled-pulls-declared-failures",product: workshopPackageProduct,verifier: repairedSyncGapProducer,hosted: {...repairedSyncGapJob,attempt: 1,upload: a.id,bytes: a.size_in_bytes,digest: a.digest,log: sha256(log)},rows};
		const sync=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/npm-sync-gaps.json",import.meta.url)));
		receipt.positions=pullsFailurePositions(sync.suites.Pulls,receipt);
	}
}
finally
{await rm(scratch,{recursive: true});}
clean();const bytes=canonicalJson(receipt);await writeFile(out,bytes,{flag: "wx"});console.log(receipt.scope+": "+sha256(bytes));
