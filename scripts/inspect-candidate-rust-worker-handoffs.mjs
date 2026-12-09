/** @file Inspect original Cargo host-worker handoffs. Does not grant installed candidate coverage. */
import assert from "node:assert/strict";
import {canonicalJson} from "../src/capsule/node.mjs";
import {rustWorkerHandoffs} from "./lib/candidate-rust-worker-handoffs.mjs";

const [directory,...extra]=process.argv.slice(2);
assert.ok(directory&&!extra.length,"Expected the handoff directory containing ordinary, reviewed and peer releases");
process.stdout.write(canonicalJson(await rustWorkerHandoffs(directory)));
