/** @file Freeze original Python/Ruby/Rust default callers and test both Rust type errors against the installed crate. */
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {cp,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {checkDefaultSites,managedDefaultPins} from "./candidate-managed-defaults.mjs";
const fixture="tests/fixtures/onboarding/optional-parameters",clients="tests/fixtures/optional-parameter-consumers/";
export const portableDefaultHosts={python: {target: "pypi",ext: "py",checks: 23},ruby: {target: "rubygems",ext: "rb",checks: 23},rust: {target: "cargo",ext: "rs",checks: 21}};
export const portableDefaultTrees={"ordinary-source": "145ed6d23428f19e2bce45d035bf98ca09756f06b35ba75e19e6fdfc78a9a7ab","reviewed-ir": "5dfe707d8d6da26a5e6d6a54fdb82bcff06a31b6f79793efb5a064199bcb14a3"};
export const portableDefaultOutput="184467440737095516160\n1461501637330902918203684832716283019655932542977\n7\n";
/**
 * Collect the optional-parameter project and caller inputs.
 *
 * @param cwd - Working directory of the source checkout.
 * @param product - Immutable product revision under test.
 */
export async function portableDefaultInputs(cwd,product=corpusCandidate)
{
	const git=(...args)=>execFileSync("git",args,{cwd}),load=p=>import(pathToFileURL(join(cwd,p)).href);
	assert.ok([corpusCandidate,workshopPackageProduct].includes(product));assert.equal(git("rev-parse","HEAD").toString().trim(),product);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const sources={},client={},bounds={},get=async p=>{const b=git("show",product+":"+p);assert.deepEqual(b,await readFile(join(cwd,p)));sources[p]=sha256(b);return b;};
	const files=["Defaults.lean","LICENSE","lakefile.toml","lean-toolchain","package.json"].map(n=>fixture+"/"+n);
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n"),files);
	for(const p of [...files,"tests/optional-parameter-language-installed.test.mjs","tests/fixtures/type-corpus/cases.mjs",...["optional-parameter-fixture","optional-parameter-ir","optional-parameter-packages","optional-parameter-language-report","optional-parameter-installed-contract","type-corpus-reviewed-ir","copied-fixture-install","type-corpus-rust","python-wheel-install","fin-container-edge-ruby-closure"].map(s=>"tests/helpers/"+s+".mjs")])await get(p);
	const invalid=await get(clients+"rust-invalid.rs");
	for(const [h,{ext}] of Object.entries(portableDefaultHosts))
	{
		client[h]=await get(clients+h+"."+ext);bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-portable-defaults/bounds."+ext,import.meta.url));sources["verifier:bounds."+ext]=sha256(bounds[h]);
	}
	const fixtureApi=await load("tests/helpers/optional-parameter-fixture.mjs"),review=fixtureApi.optionalParameterReview();checkDefaultSites(review,"value0");assert.equal(sha256(canonicalJson(review)),managedDefaultPins.review);
	const targets=Object.fromEntries(Object.keys(portableDefaultHosts).map(h=>fixtureApi.optionalParameterTargets[h]));
	/**
	 * Stage the optional-parameter project with source exports or reviewed binding IR.
	 *
	 * @param root - Destination project directory.
	 * @param route - Authoring route to exercise.
	 */
	async function configure(root,route)
	{
		assert.ok(["ordinary-source","reviewed-ir"].includes(route));const rev=route==="reviewed-ir",config={schemaVersion: 1,modules: ["Defaults"],...rev?{}:{exports: fixtureApi.optionalParameterExports},targets};
		await cp(join(cwd,fixture),root,{recursive: true,errorOnExist: true,force: false});await writeFile(join(root,"lean-bridge.exports.json"),canonicalJson(config),{flag: "wx"});
		if(rev)await writeFile(join(root,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});return config;
	}
	assert.equal(sha256(canonicalJson(sources)),product===corpusCandidate?"124740b893ef6bccfcedc116075726cbf731f56f5ddeaff7a448dd97c6909635":"59b312122e31e1ed1852195ebe02c3d6d7e0ce1ecd017e8f0055c64bbbd18e68");
	return {load,sources,client,bounds,invalid,review,configure,targets};
}
/**
 * Locate the Rust diagnostics for each forbidden argument form.
 *
 * @param source - Original source or archive input.
 * @param messages - Compiler diagnostics from the negative client.
 */
export function rustDefaultErrors(source,messages)
{
	const name="src/bin/invalid_defaults.rs",lines=source.toString().trimEnd().split("\n");
	const expected=lines.flatMap((s,i)=>/optionalparameters::(?:word|natural)\(None\)/u.test(s)?[i+1]:[]);assert.equal(expected.length,2);
	const errors=messages.filter(m=>m.reason==="compiler-message"&&m.message.level==="error").map(m=>m.message);
	const sites=errors.map(e=>{assert.equal(e.code?.code,"E0308");assert.equal(e.message,"mismatched types");const primary=e.spans.filter(s=>s.is_primary);assert.equal(primary.length,1);const [p]=primary;
		assert.equal(p.file_name,name);assert.equal(p.line_start,p.line_end);assert.equal(p.text[0].text,lines[p.line_start-1]);return p.line_start;}).sort((a,b)=>a-b);
	assert.deepEqual(sites,expected);return sites;
}
/**
 * Run the original Rust defaults caller and check invalid calls against the installed crate.
 *
 * @param root - Root directory for this isolated replay.
 * @param env - Isolated environment for the downstream build.
 * @param clean - Environment used for the clean consumer run.
 * @param source - Original source or archive input.
 * @param resolverEnv - Environment for the offline dependency resolver.
 */
export async function checkRustDefaults(root,env,clean,source,resolverEnv)
{
	await writeFile(join(root,"src/bin/invalid_defaults.rs"),source,{flag: "wx"});
	const p=spawnSync(env.LEAN_BRIDGE_CARGO,["check","--offline","--locked","--bin","invalid_defaults","--message-format=json"],{cwd: root,encoding: "utf8",timeout: 120000,maxBuffer: 4<<20,env: resolverEnv??{...clean,PATH: "/usr/bin:/bin",RUSTC: env.LEAN_BRIDGE_RUSTC,CARGO_HOME: join(root,"cargo-home"),CARGO_NET_OFFLINE: "true",CARGO_BUILD_JOBS: "1"}});
	if(p.error)throw p.error;assert.equal(p.signal,null);assert.equal(p.status,101,p.stdout+p.stderr);const messages=p.stdout.trimEnd().split("\n").map(s=>JSON.parse(s));
	const errors=messages.filter(m=>m.reason==="compiler-message"&&m.message.level==="error").map(m=>({reason: m.reason,message: {code: m.message.code,message: m.message.message,level: m.message.level,spans: m.message.spans.filter(s=>s.is_primary)}}));
	return {source: sha256(source),exit: p.status,lines: rustDefaultErrors(source,errors),errors};
}
