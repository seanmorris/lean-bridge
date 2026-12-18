/** @file Qualify one .NET, JVM or native PHP installed-package candidate from the managed workflow. */
import assert from "node:assert/strict";
import { managedCandidates } from "./lib/owned-candidate-origin.mjs";
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

const [profile,...args] = process.argv.slice(2);
assert.ok(managedCandidates.includes(profile), "Expected dotnet, jvm or php (native Composer)");
await checkOwnedCandidate(profile,args);
