/** @file Assemble the PHP-Wasm cursor author from exact frozen source inputs. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const pullsRoutes = [["sequence","next"],["checked","nextChecked"],["units","nextUnit"],["replies","nextReply"]];
// The five exact source blobs from the frozen corpus. Pinning content also works
// in a single-commit checkout of the successor, without fetching historical packages.
export const pullsFixturePins={
	"tests/fixtures/php-wasm-sync-io/lean-bridge.exports.json": "c948e413bb0ec4542c06ee2580ce5c0336c4aa6100b6c4fa663ed8842d7bbd49"
	, "tests/fixtures/php-wasm-sync-io/lean-toolchain": "2bdc48adfa58d0017e538a0ad117c5d73d35deec879978f909406a80c8037273"
	, "tests/fixtures/php-wasm-sync-io/Ledger.lean": "0a2211c53b6963ea373a6d2b9e0c27f0f58836e039e6e7fc9dcc1efbee1dec62"
	, "tests/fixtures/php-wasm-sync-io/lakefile.toml": "179493140a5e0d287b99f76bb5a219722107cb369bd5c6dcaee1c9e432dfbde0"
	, "tests/fixtures/javascript-immediate/Pulls.lean": "f892de51bad90c99eeb43026dc72ea996c86baba9dfb48692f44f2cef40d26df"
};
export const pullsProduct="c601940973e36c37c08b118f29538180f435b2ae";
export const priorPullsProduct="a80084ffba10e1209dadb752e57b35220d083a51";

/**
 * Stage a new author directory without copying caches or taking a reviewed interface from the build.
 *
 * @param cwd - Clean producer checkout containing the original fixture objects.
 * @param project - Absent destination.
 * @param review - Independently saved reviewed document, or null for ordinary discovery.
 * @param revision - Expected producer commit. The fixture bytes remain pinned to the frozen corpus.
 */
export async function stageZendPulls(cwd, project, review = null, revision = corpusCandidate)
{
	const git = (...args) => execFileSync("git", args, {cwd});
	assert.ok([corpusCandidate,priorPullsProduct,pullsProduct,workshopPackageProduct].includes(revision),"Unqualified PHP-Wasm iterator product");
	assert.equal(git("rev-parse","HEAD").toString().trim(),revision);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const frozen = async path => {
		const bytes = git("show",revision+":"+path);
		assert.equal(sha256(bytes),pullsFixturePins[path],path);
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
