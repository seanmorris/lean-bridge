/** @file Compare two original acceptance receipts and their digest-pinned public API replays. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {nativePerlBuildPair} from "./lib/candidate-native-perl-build-pair.mjs";

const [profile,candidate,...args]=process.argv.slice(2);
assert.equal(args.length,7,"Expected <native|perl> <commit> <acceptance-1> <replay-1> <replay-1-sha256> <acceptance-2> <replay-2> <replay-2-sha256> <new output>");
const trials=[];
for(const i of [0,3])
{
	const bytes=await readFile(args[i+1]);assert.equal(sha256(bytes),args[i+2]);
	const replay=JSON.parse(bytes);assert.equal(bytes.toString(),canonicalJson(replay));
	const raw=await readFile(args[i]);assert.equal(sha256(raw),replay.build.source.acceptanceSha256);
	const acceptance=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(acceptance));
	trials.push({acceptance,replay});
}
const output=canonicalJson(nativePerlBuildPair(profile,candidate,trials));
await writeFile(args[6],output,{flag: "wx"});console.log(profile+" independent installed builds agree: "+sha256(output));
