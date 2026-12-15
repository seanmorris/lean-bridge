/** @file Record the inputs and outputs of a signature build. */
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../src/capsule/node.mjs";
import {observeOracleBuilds} from "./lib/candidate-oracle-handoff.mjs";
import {signatureCapture} from "./lib/repaired-signature-builds.mjs";
const {SIGNATURE_TEST: test,SIGNATURE_CAPTURES: dir}=process.env;assert.ok(dir&&(test==="managed-dependent-fin.test.mjs"||/^(optional-parameter|direct-proof-erasure)-(native|wit)-installed\.test\.mjs$/u.test(test)));let n=0;
observeOracleBuilds(process.cwd(),async(...args)=>{assert.ok(n<2);const c=await signatureCapture(...args);await writeFile(join(dir,(n++)+".json"),canonicalJson(c),{flag: "wx"});},true,test);
