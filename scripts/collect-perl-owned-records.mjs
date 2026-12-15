/** @file Collect four exact CPAN package sets and their 32 separately relocated application runs. */
import assert from "node:assert/strict";
import {readFile,readdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {ownedCheckedRecordHostedRoutes as routes} from "../tests/helpers/owned-checked-record-hosted-contracts.mjs";
import {perlAbis} from "./lib/native-perl-candidate.mjs";
import {perlOwnerReference} from "./lib/repaired-perl-owned-records.mjs";
import {checkPerlOwnerInstalls,packPerlOwnerInstall} from "./lib/repaired-perl-owned-installs.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
const [stage,results,out,...rest]=process.argv.slice(2);assert.ok(out&&!rest.length);
/**
 * Decode a retained record and reject bytes that are not canonical JSON.
 *
 * @param path - Location of the input file or application.
 */
async function read(path){const b=await readFile(path),v=JSON.parse(b);assert.equal(canonicalJson(v),b.toString());return v;}
const {product,pin,rows}=await read(join(stage,"stage.json"));assert.ok([corpusCandidate,workshopPackageProduct].includes(product));
const sites=product===corpusCandidate?(await perlOwnerReference()).sites:(await read(join(stage,"trial.json"))).sites;
const files=routes.flatMap(r=>perlAbis.map(a=>r+"-"+a+".json"));assert.deepEqual((await readdir(results)).sort(),files.sort());
const collected=[];
for(const route of routes)
{
	const s=await read(join(stage,route,"source.json"));assert.equal(sha256(canonicalJson(s)),rows[route]);
	const runs=await Promise.all(perlAbis.map(a=>read(join(results,route+"-"+a+".json"))));
	collected.push(packPerlOwnerInstall(s,runs));
}
const receipt={schemaVersion: 1,product,pin,routes: collected};checkPerlOwnerInstalls(receipt,sites,product,pin);
await writeFile(out,canonicalJson(receipt),{flag: "wx"});console.log("Verified 32 stock CPAN installs and 32 relocated calls:",sha256(canonicalJson(receipt)));
