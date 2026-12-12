/** @file Rehearse named, offline managed callback restores against one immutable historical package set. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {reinstallManagedRefinementNuget} from "./lib/repaired-managed-refinement-nuget.mjs";
import {reinstallManagedRefinementMaven} from "./lib/repaired-managed-refinement-maven.mjs";
import {reinstallManagedRefinementComposer} from "./lib/repaired-managed-refinement-composer.mjs";

const [checkout,kind,route,target,out,...extra]=process.argv.slice(2);
const parents={subtype: "c8a8903f11e344c02e30bdc005a57fb7ab6d2092827af2ae716e058d9e873e7f",fin: "a041100461605dec0194a4b02bd1487a12cf7cc206bbdec1a15d9ba526c817e8"};
assert.ok(out&&!extra.length&&Object.hasOwn(parents,kind)&&["ordinary","reviewed"].includes(route)&&["maven","nuget","php-native"].includes(target));
const raw=await readFile(new URL("../docs/evidence/candidate-226b7fe8/managed-callback-"+kind+".json",import.meta.url));assert.equal(sha256(raw),parents[kind]);
const prior=JSON.parse(raw),cwd=await realpath(checkout),pin=prior.hosted.uploads["first-"+route],a=JSON.parse(corpusApi("artifacts/"+pin.upload));
const git=(...args)=>execFileSync("git",args,{cwd,encoding: "utf8"}).trim();assert.equal(git("rev-parse","HEAD"),prior.candidate);assert.equal(git("status","--porcelain","--untracked-files=no"),"");
assert.deepEqual([a.id,a.workflow_run.id,a.expired,a.size_in_bytes,a.digest],[pin.upload,prior.hosted.run,false,pin.bytes,pin.digest]);
const record=prior.trials[0].packs[route];assert.deepEqual(prior.trials[1].packs[route],record);
const local=await withBoundedCandidateArchive(a,null,220,root=>{
	const base={cwd,root,kind,record};
	if(target==="nuget")return reinstallManagedRefinementNuget({...base,program: prior.callers.dotnet,command: process.env.LEAN_BRIDGE_DOTNET});
	if(target==="php-native")return reinstallManagedRefinementComposer({...base,program: prior.callers["php-native"]});
	return reinstallManagedRefinementMaven({...base,callers: prior.callers});
});
await writeFile(out,canonicalJson({scope: "historical-managed-callback-named-"+target,kind,route,parent: sha256(raw),product: prior.candidate,upload: pin.upload,local}),{flag: "wx"});
console.log(kind+" "+route+" "+target+": original clients passed before and after relocation; no repaired release credit");
