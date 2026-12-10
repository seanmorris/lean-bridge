/** @file Assemble the PHP-Wasm cursor author from exact frozen source inputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const pullsRoutes = [["sequence","next"],["checked","nextChecked"],["units","nextUnit"],["replies","nextReply"]];

/**
 * Stage a new author directory without copying caches or taking a reviewed interface from the build.
 *
 * @param cwd - Frozen producer checkout.
 * @param project - Absent destination.
 * @param review - Independently saved reviewed document, or null for ordinary discovery.
 */
export async function stageZendPulls(cwd, project, review = null)
{
	const git = (...args) => execFileSync("git", args, {cwd});
	assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const frozen = async path => {
		const bytes = git("show",corpusCandidate+":"+path);
		assert.deepEqual(bytes,await readFile(join(cwd,path)));
		return bytes;
	};
	const fixture = name => frozen("tests/fixtures/php-wasm-sync-io/"+name);
	const config = JSON.parse(await fixture("lean-bridge.exports.json"));
	config.modules.push("Pulls");
	config.iterators = pullsRoutes.map(([open,next]) => ({open: "Pulls."+open,next: "Pulls."+next,close: "Pulls.finish"}));
	if(review) delete config.exports;
	else config.exports.push("Pulls.counts",...config.iterators.map(it=>it.open));
	await mkdir(project);
	const put = (name,bytes) => writeFile(join(project,name),bytes,{flag: "wx"});
	await put("lean-toolchain",await fixture("lean-toolchain"));
	await put("Ledger.lean",await fixture("Ledger.lean"));
	await put("Pulls.lean",await frozen("tests/fixtures/javascript-immediate/Pulls.lean"));
	await put("lakefile.toml",(await fixture("lakefile.toml")).toString()+'\n[[lean_lib]]\nname = "Pulls"\n');
	await put("lean-bridge.exports.json",canonicalJson(config));
	if(review) await put("public.binding-ir.json",review);
}
