/** @file Retain only a fully checked independent four-ABI historical control. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {readStockPerlFinControl} from "./lib/stock-perl-direct-fin-keys.mjs";
const [source,destination,...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length);
const history=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-direct-fin.json",import.meta.url))),raw=await readFile(source);
readStockPerlFinControl(history,raw);await writeFile(destination,raw,{flag: "wx"});
