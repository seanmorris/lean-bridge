/** @file Assemble receipts only after all four interpreters ran the original program in both modes on both routes. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {perlProofConfigs} from "./lib/candidate-perl-proof.mjs";
import {packPerlOwnerInstall} from "./lib/repaired-perl-owned-installs.mjs";
import {checkNamedRecursivePerl} from "./lib/repaired-perl-recursive-installs.mjs";
const [original,stage,results,out,...extra]=process.argv.slice(2);assert.ok(out&&!extra.length);
/**
 * Decode a retained record and reject bytes that are not canonical JSON.
 *
 * @param p - Path to the retained JSON record.
 */
async function read(p){const b=await readFile(p),r=JSON.parse(b);assert.equal(b.toString(),canonicalJson(r));return r;}
const producer=await read(original),{product,pin,rows}=await read(join(stage,"stage.json"));
assert.deepEqual([product,pin],[producer.candidate,sha256(canonicalJson(producer))]);
const paths=["ordinary-source","reviewed-ir"];assert.deepEqual((await readdir(results)).sort(),paths.flatMap(r=>perlProofConfigs.map(a=>r+"-"+a+".json")).sort());
const routes=[];for(const route of paths)
{
	const s=await read(join(stage,route,"source.json"));assert.equal(sha256(canonicalJson(s)),rows[route]);
	routes.push(packPerlOwnerInstall(s,await Promise.all(perlProofConfigs.map(a=>read(join(results,route+"-"+a+".json"))))));
}
const receipt={schemaVersion: 1,pin,product,routes};checkNamedRecursivePerl(producer,receipt);
const raw=canonicalJson(receipt);await writeFile(out,raw,{flag: "wx"});console.log("Verified 16 independent CPAN installations and relocations:",sha256(raw));
