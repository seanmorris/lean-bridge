/** @file Verify one of the paired C/C++ and Perl jobs without transferring its sibling's credit. */
import assert from "node:assert/strict";
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

const [profile,...args] = process.argv.slice(2);
assert.ok(["native", "perl"].includes(profile), "Choose native or perl");
await checkOwnedCandidate(profile, args);
