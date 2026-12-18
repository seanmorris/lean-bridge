/** @file Supply only the immutable source-history inputs evaluated while registering the checked npm tests. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {lstat,readFile,readdir,realpath} from "node:fs/promises";
import {join} from "node:path";
import {corpusCandidate,successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";

const args=process.argv.slice(2),repair=args[0]==="--repair",successor=repair||args[0]==="--successor",candidate=repair?workshopPackageProduct:successor?successorNpmProduct:corpusCandidate;
const [mode,checkout,...rest]=successor?args.slice(1):args;
assert.ok(["--prepare","--verify"].includes(mode) && checkout && !rest.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd});
assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);
const dir="docs/evidence",files=[
	"bounded-recurring-acceptance-sweep-source-history-20261027.json"
	, "ci-contract-repair-source-history-20261017.json"
	, "core-callback-evidence-replay-bound-source-history-20261027.json"
	, "core-exact-head-hosted-replay-repair-source-history-20261027.json"
	, "core-exact-head-hosted-static-repair-source-history-20261027.json"
	, "core-exact-head-replay-repair-source-history-20261027.json"
	, "core-exact-head-validation-repair-source-history-20261027.json"
	, "core-historical-evidence-reuse-live-pin-repair-source-history-20261027.json"
	, "core-inherited-record-replay-bound-source-history-20261027.json"
	, "core-inherited-record-type-surface-batch-source-history-20261027.json"
	, "core-legacy-owned-evidence-replay-bound-source-history-20261027.json"
	, "core-recursive-callable-evidence-pin-repair-source-history-20261027.json"
	, "core-recursive-callable-replay-bound-source-history-20261027.json"
	, "core-replay-integration-endpoint-repair-source-history-20261027.json"
	, "default-branch-ci-trigger-budget-source-history-20261027.json"
	, "optional-parameter-current-line-integration-source-history-20261029.json"
	, "optional-parameter-dispatch-bridge-source-history-20261029.json"
	, "optional-parameter-focused-ci-source-history-20261029.json"
	, "optional-parameter-source-history-20261028.json"
	, "recurring-acceptance-documentation-source-history-20261027.json"
];
// These records describe edits to the historical sources, not installed executions, archives or receipts.
assert.equal(new Set(files).size,20);assert.ok(files.every(f=>/^[a-z-]+-source-history-\d{8}\.json$/u.test(f)));
const paths=files.map(f=>dir+"/"+f);
if(mode==="--prepare")
{
	// A live CI checkout must start without any of the retained evidence. Do not replace local files.
	await assert.rejects(lstat(join(cwd,dir)),{code: "ENOENT"});
	git("restore","--source="+candidate,"--worktree","--ignore-skip-worktree-bits","--",...paths);
}
assert.deepEqual((await readdir(join(cwd,dir))).sort(),files);
let bytes=0;
for(const p of paths)
{
	const b=await readFile(join(cwd,p));bytes+=b.length;assert.deepEqual(b,git("show",candidate+":"+p),p);
}
assert.ok(bytes>0 && bytes<3*1024**2);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const names=["callback Subtypes install from reproducible ordinary and reviewed npm builds","callback checked records install from reproducible ordinary and reviewed npm builds"];
const selected=names.map(s=>"^"+s+"$").join("|"),env={...process.env};
for(const key of Object.keys(env)) if(key.startsWith("LEAN_BRIDGE_")) delete env[key];
const tap=execFileSync(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","--test-name-pattern="+selected,"tests/callback-subtype-npm-browser.test.mjs","tests/callback-checked-record-npm-browser.test.mjs"],{cwd,env,encoding: "utf8",timeout: 90000});
for(const name of names) assert.ok(tap.includes(" - "+name+" # SKIP"),tap);
assert.match(tap,/# tests 2\n# suites 0\n# pass 0\n# fail 0\n# cancelled 0\n# skipped 2\n/u);
console.log("Both original tests registered; no acceptance calls ran. Read "+bytes+" bytes in "+files.length+" pinned source-history files.");
