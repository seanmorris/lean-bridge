/** @file Join six independently verified native Composer receipts without running a compiler. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {composerUploads,nativePhpInventory} from "./lib/successor-native-php-inventory.mjs";
import {repairedComposerInventory} from "./lib/repaired-composer-inventory.mjs";

const [dir,out,mode,...extra]=process.argv.slice(2),repair=mode==="--repair";assert.ok(dir&&out&&(mode===undefined||repair)&&!extra.length,"Expected RECEIPT_DIRECTORY NEW_BUNDLE [--repair]");
const suites={};for(const slug of Object.keys(composerUploads))
{
	const raw=await readFile(join(dir,"php-"+slug+".json"),"utf8"),r=JSON.parse(raw);assert.equal(raw,canonicalJson(r));suites[slug]=r;
}
const positions=repair?repairedComposerInventory(await readFile(new URL("../docs/evidence/successor-c601940/native-php-corpus-hosted.json",import.meta.url)),suites):nativePhpInventory(suites);
const raw=canonicalJson({scope: repair?"repaired-installed-native-composer-corpus":"successor-installed-native-composer-corpus",suites,positions});
await writeFile(out,raw,{flag: "wx"});console.log(positions.length+" distinct native Composer positions: "+sha256(raw));
