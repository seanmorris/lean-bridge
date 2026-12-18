/** @file Read installed C, C++ or Perl signatures before releasing the temporary verified archive tree. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readOwnedBuild} from "./lib/owned-clean-build-comparison.mjs";
import {nativePerlSites} from "./lib/candidate-owned-native-perl-sites.mjs";

const [profile,candidate,directory,pin,name,...extra]=process.argv.slice(2);
assert.ok(["native","perl"].includes(profile) && directory && name && !extra.length,"Expected: <native|perl> <candidate> <retained bundle> <accepted receipt SHA-256> <new output>");
const read=p=>execFileSync("git",["show",candidate+":"+p]);
let sites;
const build=await readOwnedBuild(profile,candidate,directory,pin,async(root,acceptance)=>{
	sites=await nativePerlSites(profile,root,acceptance,read);
});
const bytes=canonicalJson({build,sites});await writeFile(name,bytes,{flag: "wx"});
console.log("Verified "+profile+" layouts and relocated clients on "+candidate+": "+sha256(bytes));
