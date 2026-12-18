/** @file Rehearse stock RubyGems or pip reinstalls against the earlier release without repaired credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkRubyBuild,rubyFixtures} from "./lib/candidate-ruby-corpus.mjs";
import {checkPythonBuild,pythonFixtures} from "./lib/candidate-python-corpus.mjs";
import {replayPythonInstall} from "./lib/repaired-python-corpus.mjs";
import {replayRubyInstall} from "./lib/repaired-ruby-corpus.mjs";
import {scriptedCorpusLane,scriptedCorpusClaims} from "./lib/successor-scripted-corpus.mjs";

const args=process.argv.slice(2),py=args[0]==="--python";if(py||args[0]==="--ruby")args.shift();
const [checkout,output,saved,...extra]=args;assert.ok(checkout&&output&&!extra.length);const profile=py?"python":"ruby";
const cwd=await realpath(checkout),raw=await readFile(new URL("../docs/evidence/successor-c601940/"+(py?"pypi":"rubygems")+"-corpus-hosted.json",import.meta.url));
const p=JSON.parse(raw),h=p.hosted,lane=scriptedCorpusLane(profile,py?48929744331:48930025283,py?150488809134:150489737164);
assert.equal(sha256(raw),py?"c1a3e8c8867849dab3af85a7de238478a13d600a5dada617afa2518646b54e6d":"f3a5d39da8356ed4c572c2a2c419f5bc5af79b7437a6e5a90d8687de1c20bf49");
assert.deepEqual(scriptedCorpusClaims(profile,lane,p),p.positions);assert.equal(execFileSync("git",["rev-parse","HEAD"],{cwd,encoding: "utf8"}).trim(),p.product);
assert.equal(execFileSync("git",["status","--porcelain","--untracked-files=no"],{cwd}).length,0);
const a=JSON.parse(corpusApi("artifacts/"+(py?16597932582:16598442184)));
assert.deepEqual([a.id,a.workflow_run.id,a.workflow_run.head_sha,a.size_in_bytes,a.digest,a.expired],[h.id,h.run,p.verifier,h.bytes,h.digest,false]);
const installs=await withBoundedCandidateArchive(a,saved,lane.maxMiB,async root=>{
	const check=py?checkPythonBuild:checkRubyBuild,replay=py?replayPythonInstall:replayRubyInstall;
	const out={};for(const suite of Object.keys(py?pythonFixtures:rubyFixtures))
	{
		const first=join(root,suite,"first"),rows=await check(first,suite);assert.deepEqual(rows,p.results[suite]);
		assert.deepEqual(await check(join(root,suite,"second"),suite,first),rows);out[suite]={};
		for(const row of rows)
		{out[suite][row.path]=replay(cwd,suite,join(first,row.path),row);console.log(suite+"/"+row.path+" historically restored by name");}
	}
	return out;
});
await writeFile(output,canonicalJson({scope: "historical-"+profile+"-control-no-repair-credit",product: p.product,parent: sha256(raw),installs}),{flag: "wx"});
