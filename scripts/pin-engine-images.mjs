#!/usr/bin/env node
/** @file Import a complete, reviewed image release. Does not publish, commit, or push. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {engineDefinitionSha256,engineImagePinsPath} from "../src/build/engine-images.mjs";
import {approvedQualification,importPins} from "./lib/engine-promotion.mjs";

const [file,approved,...paths]=process.argv.slice(2);
assert.ok(file&&approved&&paths.length,"Usage: pin-engine-images.mjs QUALIFICATION.json APPROVED_SHA256 RECORD.json...");
const revision=execFileSync("git",["rev-parse","HEAD"],{encoding: "utf8"}).trim();
const qualification=await approvedQualification(file,approved,revision,await engineDefinitionSha256("."));
const records=await Promise.all(paths.map(async path=>JSON.parse(await readFile(path,"utf8"))));
await importPins(engineImagePinsPath,qualification,records,approved);
console.log("Review the local change to",engineImagePinsPath);
