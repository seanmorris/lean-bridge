/** @file Reopen both original cold Python Journal builds on both ABIs, preserving one exact deduplicated wheel feed. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,link,mkdir,readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as product} from "./lib/candidate-npm-corpus.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {replayNativeIo} from "./lib/candidate-native-io-replay.mjs";
import {fetchPythonJournalOriginals,pythonJournalAbis,pythonJournalRoutes,pythonJournalOriginalHashes} from "./lib/python-journal-original.mjs";
const [checkout,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);const cwd=await realpath(checkout),out=resolve(destination),git=(...a)=>execFileSync("git",a,{cwd}),read=p=>git("show",product+":"+p),save=(p,v)=>writeFile(p,canonicalJson(v),{flag: "wx"});assert.equal(cwd,await realpath(process.cwd()));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);const {records,events}=fetchPythonJournalOriginals(),configuration=JSON.parse(read("tests/fixtures/native-sync-io/lean-bridge.exports.json")),configurationSource=sha256(read("tests/fixtures/native-sync-io/lean-bridge.exports.json"));await mkdir(out);await mkdir(join(out,"pool"));const pool=new Set(),origins={};
for(const abi of pythonJournalAbis)
{
	const {old,artifact}=records[abi];await withBoundedCandidateArchive(artifact,null,256,async root=>{
		const checked=await replayNativeIo(root,"journal-python"+abi,events,read),{candidate,hosted,log,schemaVersion,scope,verifier,...expected}=old;assert.deepEqual(checked,expected);assert.equal(candidate,product);assert.equal(schemaVersion,1);assert.equal(scope,"installed-native-io");await mkdir(join(out,abi));
		for(const route of pythonJournalRoutes)
		{
			const source=join(root,"first/handoffs",route),folder=join(out,abi,route),handoff=join(folder,"handoff");await mkdir(join(handoff,"archives"),{recursive: true});const receipt=JSON.parse(await readFile(join(source,"package-set-receipt.json")));for(const name of ["package-set-receipt.json","package-set-receipt.json.sha256","binding-ir.json","host-export-evidence.json"])await copyFile(join(source,name),join(handoff,name));
			for(const p of receipt.packages)for(const a of p.artifacts)
			{
				const file=join(source,a.path),shared=join(out,"pool",a.sha256+".whl");assert.equal(sha256(await readFile(file)),a.sha256);if(!pool.has(a.sha256))
				{await link(file,shared);pool.add(a.sha256);}assert.equal(sha256(await readFile(shared)),a.sha256);await link(shared,join(handoff,a.path));
			}const data={configuration,configurationSource,receipt,ir: JSON.parse(await readFile(join(source,"binding-ir.json"))),elaboration: JSON.parse(await readFile(join(source,"host-export-evidence.json")))};await save(join(folder,"data.json"),data);
		}origins[abi]={acceptance: pythonJournalOriginalHashes[abi],hosted,log,verifier,comparison: old.comparison};console.log("Authenticated both original Python Journal builds for CPython "+abi);
	});
}
assert.equal(pool.size,5);await writeFile(join(out,"consumer.py"),read("tests/fixtures/native-sync-io-clients/consumer.py"),{flag: "wx"});await save(join(out,"origin.json"),{schemaVersion: 1,product,source: sha256(read("tests/fixtures/native-sync-io-clients/consumer.py")),origins});
