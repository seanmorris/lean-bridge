/** @file Recreate the two Ledger author projects, without generating the review from the current build. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

const reviewFile=new URL("../../tests/fixtures/candidate-npm-consumers/ledger-io.binding-ir.json",import.meta.url);
export const ledgerReviewDigest="542c7314e486ebb1825e38c07eef53124eca91e84703cea4e7beb6f985804c7a";
export const ledgerTrees={ordinary: "b20b424d34ba1e9b5aa4ef7f6a56cdbfc4a926b38f474c5befa318168e9a1f2d",reviewed: "c6e8c68c1ff101ad1643006263c5de93a6d27dbf6a23826ed741ced9877ad0e1"};

/**
 * Reproduce the source transformation from the candidate's javascript-wasm-io-package-flow.
 * The review is the exact independent input recovered from the previously recorded reviewed archive.
 *
 * @param cwd - Candidate Git checkout.
 * @param project - New directory to hold this single author input.
 * @param route - Ordinary or reviewed authoring route.
 * @param inspect - Candidate source inventory function.
 */
export async function prepareLedgerAuthor(cwd,project,route,inspect)
{
	assert.ok(Object.hasOwn(ledgerTrees,route));
	const git=p=>execFileSync("git",["show",corpusCandidate+":"+p],{cwd});
	const fixture="tests/fixtures/php-wasm-sync-io/",files={};
	for(const name of ["Ledger.lean","lakefile.toml","lean-toolchain","lean-bridge.exports.json"]) files[name]=git(fixture+name).toString();
	files["RubyIO.lean"]=git("tests/fixtures/ruby-sync-io/RubyIO.lean").toString().replace("import Journal","import Ledger");
	files["lakefile.toml"]+='\n[[lean_lib]]\nname = "RubyIO"\n';
	const config=JSON.parse(files["lean-bridge.exports.json"]);config.modules.push("RubyIO");
	config.exports.push(...[...files["RubyIO.lean"].matchAll(/^def (rt_\w+|nested) /gmu)].map(m=>"RubyIO."+m[1]));
	config.targets={npm: {name: "@example/ledger-io",version: "1.0.2"}};
	if(route==="reviewed")
	{
		delete config.exports;files["ledger.binding-ir.json"]=JSON.stringify(JSON.parse(await readFile(reviewFile)),null,4)+"\n";
		assert.equal(sha256(files["ledger.binding-ir.json"]),ledgerReviewDigest);
	}
	files["lean-bridge.exports.json"]=canonicalJson(config);
	await mkdir(project);for(const [name,b] of Object.entries(files)) await writeFile(join(project,name),b,{flag: "wx"});
	const {sourceTreeSha256}=await inspect(project);assert.equal(sourceTreeSha256,ledgerTrees[route],route);
	return sourceTreeSha256;
}
