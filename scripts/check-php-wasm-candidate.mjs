#!/usr/bin/env node
/** @file Check the exact php-wasm owned checked-record candidate shard. */
import { checkOwnedCandidate } from "./lib/owned-candidate.mjs";

const args = process.argv.slice(2);
const shapes = args[0] === "--with-shapes";
if(shapes) args.shift();
await checkOwnedCandidate("php-wasm", args, {shapes});
