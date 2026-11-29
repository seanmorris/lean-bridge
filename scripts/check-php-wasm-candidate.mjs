#!/usr/bin/env node
/** @file Check the exact php-wasm owned checked-record candidate shard. */
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

await checkOwnedCandidate("php-wasm", process.argv.slice(2));
