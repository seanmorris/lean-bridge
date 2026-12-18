/** @file Retain exactly the verified record, without replacing an existing receipt. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {originalPhpRecursive} from "./lib/repaired-php-recursive-builds.mjs";
import {checkStockRecursiveComposer,recursiveComposerControlPin,stockRecursiveComposerPositions} from "./lib/repaired-recursive-composer-inventory.mjs";
const [kind,src,dest,...extra]=process.argv.slice(2);assert.ok(src&&dest&&!extra.length);
const bytes=await readFile(src),r=JSON.parse(bytes),old=await originalPhpRecursive();
assert.equal(bytes.toString(),canonicalJson(r));checkStockRecursiveComposer(old,r,kind);
if(kind==="control")assert.equal(sha256(bytes),recursiveComposerControlPin);
else
{
	const control=JSON.parse(await readFile(new URL("../docs/evidence/package-repair-f3376a0/php-recursive-install-control.json",import.meta.url)));
	const ids=stockRecursiveComposerPositions(old,control,r,new Set());console.log("Verified repaired cases:",ids.length);
}
await writeFile(dest,bytes,{flag: "wx"});console.log(kind,sha256(bytes));
