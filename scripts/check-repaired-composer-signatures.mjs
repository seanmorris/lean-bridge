/** @file Check repaired native PHP signatures against both Composer builds. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {inspectRepairedComposerSignatures} from "./lib/repaired-composer-signature-builds.mjs";
const [checkout,suite,root,...extra]=process.argv.slice(2);assert.ok(root&&!extra.length);
const raw=canonicalJson(await inspectRepairedComposerSignatures(checkout,suite,root,process.env.GITHUB_SHA));
await writeFile(join(root,"comparison.json"),raw,{flag: "wx"});console.log("Repaired Composer "+suite+" cold builds and installed clients "+sha256(raw));
