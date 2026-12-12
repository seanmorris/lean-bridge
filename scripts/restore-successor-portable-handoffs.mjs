/** @file Restore only the original consumer package sets and offline Cargo dependencies; do not build Lean. */
import assert from "node:assert/strict";
import {cp,mkdir,readFile,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {portableBaseDigest,portableResumeInput} from "./lib/successor-portable-resume.mjs";

const [dest,...extra]=process.argv.slice(2);assert.ok(dest&&!extra.length);
const raw=await readFile(new URL("../docs/evidence/successor-c601940/portable-exchange-base-hosted.json",import.meta.url));
assert.equal(sha256(raw),portableBaseDigest);const parent=JSON.parse(raw),input=portableResumeInput(parent,process.env.GITHUB_SHA);
if(dest==="--preflight")
{console.log("Verified retained portable exchange input "+portableBaseDigest);process.exit(0);}
const directory=resolve(dest);await mkdir(directory);await mkdir(join(directory,"packages"));
for(const key of ["ordinary","reviewed","vendor"])
{
	const p=parent.pins[key],a={id: p.upload,size_in_bytes: p.bytes,digest: p.digest};
	await withBoundedCandidateArchive(a,null,key==="vendor"?96:240,root=>cp(root,key==="vendor"?join(directory,"vendor"):join(directory,"packages",key),{recursive: true,errorOnExist: true,force: false}));
	console.log("Restored original "+key+" "+p.upload+" "+p.digest);
}
const bytes=canonicalJson(input);await writeFile(join(directory,"field-input.json"),bytes,{flag: "wx"});console.log("Restored field packages "+sha256(bytes));
