/** @file Independently check all four exact npm selections and run emitted strict TypeScript against each original handoff. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,rm,writeFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { openCorpusUpload } from "./lib/candidate-corpus-upload.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { runStrictNestedCaller } from "./lib/candidate-ts-records.mjs";
import { checkNestedBrowserSelection } from "./lib/candidate-nested-browser-cells.mjs";
import { nestedCheckedRecordNpmRoutes } from "../tests/helpers/nested-checked-record-npm-fixture.mjs";

const args=process.argv.slice(2),scoped=args[0]==="--verifier";
const verifier=scoped ? args.splice(0,2)[1] : corpusCandidate;
const [checkout,id,out,savedZip,...extra]=args; assert.ok(out && !extra.length);
const cwd=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),corpusCandidate); assert.equal(git("status","--porcelain","--untracked-files=no"),"");
const checker="scripts/check-nested-checked-record-browser-ci.mjs",lane="nested-checked-record-browser";
const {root,extracted,hostedRun}=await openCorpusUpload(scoped ? "npm-nested-records" : lane,verifier,id,out,savedZip);
try
{
	const base=scoped ? extracted.root : join(extracted.root,lane+"-ci"),routes=[];
	for(const route of nestedCheckedRecordNpmRoutes)
	{
		const dir=join(base,"records",route),tests=join(base,route);
		const before=await readFile(join(tests,"runtime-before.json")); assert.deepEqual(await readFile(join(tests,"runtime-after.json")),before);
		const taps=["npm","browser","controls"].map(name=>["--"+name+"-tap",join(tests,name+".tap")]);
		const sourceFlags=["producer","npm-checker","consumer","checker"].flatMap(k=>["--"+k,corpusCandidate]);
		const verified=execFileSync(process.execPath,[
			checker,"--route",route,...sourceFlags,"--directory",dir,...taps.flat()
			, "--runtime",join(tests,"runtime-before.json")
		],{cwd,maxBuffer: 4<<20});
		assert.deepEqual(verified,await readFile(join(tests,"verification.json")));
		const accepted=JSON.parse(verified),npm=JSON.parse(await readFile(join(dir,"report.json")));
		assert.deepEqual(npm.builds,[npm.builds[0],npm.builds[0]]); assert.deepEqual([accepted.producerCommit,accepted.consumerCommit],[corpusCandidate,corpusCandidate]);
		const typescript=await runStrictNestedCaller(join(dir,"handoff"),npm.apiMode);
		const build=npm.builds[0]; assert.deepEqual([typescript.receiptSha256,typescript.component,typescript.runtime],
			[build.receiptSha256,build.componentArchiveSha256,build.runtimeArchiveSha256]);
		const row={route,accepted,build,typescript,positions: npm.positions,callers: npm.callers,original: sha256(verified)};
		checkNestedBrowserSelection(row); routes.push(row);
	}
	assert.equal(git("status","--porcelain","--untracked-files=no"),"");
	const compact=canonicalJson({
		schemaVersion: 1,candidate: corpusCandidate,verifier
		, scope: "installed-nested-record-npm"
		, hosted: hostedRun,checker: sha256(await readFile(join(cwd,checker))),routes
	});
	await writeFile(join(root,"acceptance.json"),compact,{flag: "wx"}); console.log("Nested npm selections: "+sha256(compact));
}
finally
{ await rm(extracted.root,{recursive: true,force: true}); }
