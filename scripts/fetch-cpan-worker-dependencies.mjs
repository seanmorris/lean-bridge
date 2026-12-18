/** @file Fetch the four original, digest-pinned CPAN distributions for the offline worker mirror. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {sha256} from "../src/capsule/node.mjs";
import {workerDistAuthor,workerMirrorUpstream} from "./lib/repaired-cpan-worker-mirror.mjs";
const [dest,...rest]=process.argv.slice(2);assert.ok(dest&&!rest.length);const dir=resolve(dest);await mkdir(dir);
for(const [dist,expected] of Object.entries(workerMirrorUpstream))
{
	const file=dist+".tar.gz",url="https://cpan.metacpan.org/authors/id/"+workerDistAuthor(dist)+"/"+file;
	const bytes=execFileSync("curl",["--fail","--silent","--show-error","--location","--retry","2","--max-time","45",url],{maxBuffer: 2<<20});
	assert.equal(sha256(bytes),expected,dist);await writeFile(join(dir,file),bytes,{flag: "wx"});
}
