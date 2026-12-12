/** @file Reinstall one exact wheel on both pinned downstream Python floors. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson} from "../src/capsule/node.mjs";
import {reinstallPythonCorpus} from "./lib/repaired-python-corpus.mjs";
const [cwd,suite,dir,...extra]=process.argv.slice(2);assert.ok(dir&&!extra.length);
process.stdout.write(canonicalJson(await reinstallPythonCorpus(cwd,suite,dir,JSON.parse(readFileSync(0)))));
