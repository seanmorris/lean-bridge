/** @file Join six independently verified native Composer receipts without running a compiler. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {composerUploads,nativePhpInventory} from "./lib/successor-native-php-inventory.mjs";

const [dir,out,...extra]=process.argv.slice(2);assert.ok(dir&&out&&!extra.length,"Expected RECEIPT_DIRECTORY NEW_BUNDLE");
const suites={};for(const slug of Object.keys(composerUploads))
{
	const raw=await readFile(join(dir,"php-"+slug+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));suites[slug]=r;
}
const positions=nativePhpInventory(suites),raw=canonicalJson({scope: "successor-installed-native-composer-corpus",suites,positions});
await writeFile(out,raw,{flag: "wx"});console.log(positions.length+" distinct native Composer positions: "+sha256(raw));
