/** @file Frozen author sources and original Python/Ruby/Rust callers for earlier-argument Fin bounds. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkLiveBindings,livePins,liveRefinements} from "./candidate-managed-dependent.mjs";
export const portableLive={python: {target: "pypi",ext: "py",checks: 2038},ruby: {target: "rubygems",ext: "rb",checks: 2037},rust: {target: "cargo",ext: "rs",checks: 2035}};
export const portableLiveSettings=Object.fromEntries(Object.values(portableLive).map(({target})=>[target,{name: "dependentfin",version: "1.0.0"}]));
export const portableLiveTrees={"ordinary-source": "1849df23b6e03911002c95b7f4e8dc0c0750e0d619cc27f2b25980fb5a80a6b8","reviewed-ir": "26a7e4c0eb306bd26bb62d56be64eaf97de814c85e2e193ad2a156ccd9c6046e"};
export const portableLiveBounds={python: "4b0a4e2a82740a97a0c52b8f63a24b95035437efa5211262bb923028edc5c071",ruby: "92bbd63b13f5b408574b44c6617ca7f982860fa6074a198b718b75b8e6f595e8",rust: "3d27505f3643e3008f7d1e056fbeb2ab5e07c539d813d419012c6b37493ef3a9"};
/**
 * Read the immutable project inputs used to build the portable client.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function portableLiveInputs(cwd,product=corpusCandidate)
{
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},client={},bounds={},base="tests/fixtures/onboarding/native-dependent-fin",files=["DependentFin.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"];
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",base).toString().trim().split("\n"),files.map(f=>base+"/"+f));
	const get=async p=>{const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	for(const p of [
		...files.map(f=>base+"/"+f)
		, "tests/managed-dependent-fin.test.mjs"
		, "tests/helpers/managed-dependent-fin.mjs"
		, "tests/helpers/type-corpus-reviewed-ir.mjs"
		, "tests/fixtures/type-corpus/cases.mjs"

		, "tests/helpers/copied-fixture-install.mjs"
		, "tests/helpers/type-corpus-rust.mjs"
		, "tests/helpers/fin-container-edge-ruby-closure.mjs"])await get(p);
	const spec=await load("tests/helpers/managed-dependent-fin.mjs"),review=spec.dependentFinReviewedIr();assert.deepEqual(spec.dependentFinRefinements,liveRefinements);
	checkLiveBindings(review);assert.equal(sha256(canonicalJson(review)),livePins.review);
	for(const [h,{target,ext}] of Object.entries(portableLive))
	{
		assert.deepEqual(spec.dependentFinTargets[h],[target,portableLiveSettings[target]]);
		client[h]=await get("tests/fixtures/dependent-fin-consumers/"+h+"."+ext);
		bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-portable-dependent/bounds."+ext,import.meta.url));sources["verifier:bounds."+ext]=sha256(bounds[h]);
		assert.equal(sha256(bounds[h]),portableLiveBounds[h]);
	}
	assert.equal(sha256(canonicalJson(sources)),product===corpusCandidate?"896c310d6f560e86018cf026baf684491ecfe75c5527e6c309e9badaedd46a39":"462b18ad4064c582455b3436a899d76ec1697581cceccde17173c4503fbb6a6b");
	return {load,sources,client,bounds,review};
}
