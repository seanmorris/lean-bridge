#!/usr/bin/env node
/** @file Check the exact javascript owned checked-record candidate shard. */
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

await checkOwnedCandidate("javascript", process.argv.slice(2));
