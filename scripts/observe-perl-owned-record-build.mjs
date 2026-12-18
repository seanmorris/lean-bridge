/** @file Capture the Perl owned-record compiler outputs for one release. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
import {collectPerlOwnerBuild,perlOwnerTest} from "./lib/repaired-perl-owned-records.mjs";
const folder=process.env.LEAN_BRIDGE_OWNER_CAPTURES;assert.ok(folder);
observeOracleBuilds(process.cwd(),async(...args)=>{
	const capture=await collectPerlOwnerBuild(...args);await writeFile(join(folder,capture.route+".json"),canonicalJson(capture),{flag: "wx"});
},true,perlOwnerTest.split("/").at(-1));
