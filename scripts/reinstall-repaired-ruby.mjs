/** @file Run one bounded, independent RubyGems restore inside the selected userspace. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson} from "../src/capsule/node.mjs";
import {reinstallRubyCorpus} from "./lib/repaired-ruby-corpus.mjs";

const [cwd,suite,dir,...extra]=process.argv.slice(2);assert.ok(dir&&!extra.length);
process.stdout.write(canonicalJson(await reinstallRubyCorpus(cwd,suite,dir,JSON.parse(readFileSync(0)))));
