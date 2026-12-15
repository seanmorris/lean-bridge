/** @file Compare the managed signature packages from independent compiler runs. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compareManagedNugetBuilds,inspectManagedSignatureBuilds} from "./lib/repaired-managed-signature-builds.mjs";
import {originalManagedControl} from "./lib/managed-signature-controls.mjs";
const [suite,root,...extra]=process.argv.slice(2);assert.ok(root&&!extra.length);
const record=await inspectManagedSignatureBuilds(suite,root,process.env.GITHUB_SHA);
compareManagedNugetBuilds(suite,await originalManagedControl(suite),record);
const bytes=canonicalJson(record);
await writeFile(join(root,"comparison.json"),bytes,{flag: "wx"});console.log("Repaired managed",suite,"cold builds and installed clients",sha256(bytes));
