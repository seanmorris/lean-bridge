#!/usr/bin/env node
/** @file Check the exact WIT/WASI owned checked-record candidate shard. */
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

await checkOwnedCandidate("wit", process.argv.slice(2));
