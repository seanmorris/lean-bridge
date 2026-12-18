/** @file Project Perl function identity from an authenticated original ZIP without unpacking its package payloads. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { stat,writeFile } from "node:fs/promises";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { callbackSubtypeHostedDigest as hashFile } from "../tests/helpers/callback-subtype-hosted-archive.mjs";
import { addPerlCallableCells } from "./lib/candidate-perl-callable-cells.mjs";
import { replayPerlIdentity } from "./lib/candidate-perl-identity.mjs";

const [zip,out,...extra]=process.argv.slice(2);assert.ok(zip && out && !extra.length,"Expected original CPAN corpus ZIP and a new receipt filename");
const dir=new URL("../docs/evidence/candidate-226b7fe8/",import.meta.url),read=k=>readFileSync(new URL(k+".json",dir));
const ledger=JSON.parse(read("ledger"));assert.equal(addPerlCallableCells(new Map(),ledger,read),152);
const bytes=read("perl-callables"),base=JSON.parse(bytes);assert.equal((await stat(zip)).size,base.hosted.bytes);
assert.equal("sha256:"+await hashFile(zip),base.hosted.digest);
const source=execFileSync("git",["show",ledger.candidate+":tests/fixtures/callable-consumers/perl.pl"],{encoding: "utf8"});
const routes=replayPerlIdentity(base,p=>execFileSync("unzip",["-p",zip,p],{maxBuffer: 8<<20}),source);
const raw=canonicalJson({schemaVersion: 1,scope: "installed-perl-direct-callable-identity",candidate: ledger.candidate,source: sha256(bytes),zip: base.hosted.digest,caller: base.caller,routes});
await writeFile(out,raw,{flag: "wx"});console.log("Perl direct identity: "+sha256(raw));
