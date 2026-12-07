/** @file Qualify a single Python, Ruby or Rust installed-package candidate. */
import assert from "node:assert/strict";
import { languageCandidates } from "./lib/owned-candidate-origin.mjs";
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

const [profile,...args] = process.argv.slice(2);
assert.ok(languageCandidates.includes(profile), "Expected python, ruby or rust");
await checkOwnedCandidate(profile,args);
