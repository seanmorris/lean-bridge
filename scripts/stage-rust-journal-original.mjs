/** @file Reopen both authentic Journal compiler passes and retain only their exact downstream handoffs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayNativeIo} from "./lib/candidate-native-io-replay.mjs";
import {fetchRustJournalOriginal,rustJournalOriginalHash,rustJournalRoutes,rustJournalRoute} from "./lib/rust-journal-original.mjs";
import {repairedRustJournalInputs} from "./lib/repaired-rust-journal.mjs";
import {openStockRustJournal} from "./lib/stock-rust-journal.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),git=(...a)=>execFileSync("git",a,{cwd}),read=p=>git("show",corpusCandidate+":"+p),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});assert.equal(cwd,await realpath(process.cwd()));assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
const inputs=await repairedRustJournalInputs(cwd,corpusCandidate),{old,artifact,events}=fetchRustJournalOriginal();await mkdir(out);
await withBoundedCandidateArchive(artifact,null,256,async root=>{
	const checked=await replayNativeIo(root,"journal-rust",events,read),{candidate,hosted,log,schemaVersion,scope,verifier,...expected}=old;assert.deepEqual(checked,expected);assert.equal(candidate,corpusCandidate);assert.equal(schemaVersion,1);assert.equal(scope,"installed-native-io");
	const configuration=JSON.parse(read("tests/fixtures/native-sync-io/lean-bridge.exports.json")),configurationSource=sha256(read("tests/fixtures/native-sync-io/lean-bridge.exports.json"));
	for(const route of rustJournalRoutes)
	{
		const source=join(root,"first/handoffs",rustJournalRoute(route)),dest=join(out,route);await mkdir(dest);await cp(source,join(dest,"handoff"),{recursive: true,errorOnExist: true,force: false});
		const data={configuration,configurationSource,receipt: JSON.parse(await readFile(join(source,"package-set-receipt.json"))),ir: JSON.parse(await readFile(join(source,"binding-ir.json"))),elaboration: JSON.parse(await readFile(join(source,"host-export-evidence.json")))};
		const opened=await openStockRustJournal(join(dest,"handoff"),data);await save(join(dest,"origin.json"),{schemaVersion: 1,product: candidate,original: rustJournalOriginalHash,route,sources: inputs.sources,origin: {hosted,log,verifier,comparison: old.comparison},data,opened});await writeFile(join(dest,"consumer.rs"),inputs.client,{flag: "wx"});await writeFile(join(dest,"observations.rs"),inputs.boundary,{flag: "wx"});console.log("Authenticated original Rust Journal "+route+" "+sha256(canonicalJson(data)));
	}
});
