/** @file Exact candidate inputs for functions with fixed Fin parameters and results. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

export const directFinRoutes=["ordinary-source","reviewed-ir"];
export const directFinTrees={
	"ordinary-source": "b08b0e0f76f66526f8f77e335e40cba144556dcca68760a57434dad90b52fcac"
	, "reviewed-ir": "2ef1c093c259ee29ce00a0dbf824b36ee352ca602f1792b80e9fb2b5acd90aeb"
};
export const directFinChecks={c: 2029,cpp: 2020};
export const directFinCallers={
	c: "0fb1fef7950dd2786e5f26e4bdbe33790af3af530236fced2819f150b0cad12a"
	, cpp: "a0ec788a8ab053eeb116d774492a139a36460fce9fb32577cabeb378fcbc123e"
};
const fixture="tests/fixtures/onboarding/native-fin";
const files=["LICENSE","NativeFin.lean","lakefile.toml","lean-toolchain","package.json"];
const helpers=["copied-fixture-install","cpp-fin-dispatch","native-fin-consumers","native-fin-count-interposer","native-fin-dispatch","reviewed-fin-fixture","type-corpus-reviewed-ir"];
const paths=[...files.map(f=>fixture+"/"+f),...helpers.map(h=>"tests/helpers/"+h+".mjs"),"tests/native-fin.test.mjs"];
export const directFinSources="6a775f29d68696015fe634c9f0a91a77feca63cd9bbc2b6f4ee19461f73b1371";
export const repairedDirectFinSources="c7413b0133f9006c229200b7bd750888edd5bc73e6858cd62a39d58820fca8cd";
export const directFinReview="8625ab1359092d863c03b62879905ad7a83db8c5af69d8f5a9ad2d306c3c3d1f";
const bound=n=>n===null?null:{kind: "fin",bound: String(n)};
const wide=(2n**70n).toString();
export const directFinContract=Object.fromEntries([
	["impossible",[0],null]
	, ["label",[null,4,null],null]
	, ["mirror",[10],10]
	, ["only",[1],null]
	, ["succHuge",[wide],wide],["twice",[300],null],["wrap",[null],7]
].map(([name,args,result])=>["NativeFin."+name,{parameters: args.map(bound),result: bound(result)}]));

/**
 * Validate the actual declaration set, not just the bounds of the exports that happened to survive.
 *
 * @param ir - Published binding with a refinement for every Fin argument and result.
 */
export function checkDirectFinDeclarations(ir)
{
	assert.equal(ir.declarations.length,Object.keys(directFinContract).length);
	assert.deepEqual(Object.fromEntries(ir.declarations.map(d=>[d.source.declaration,d.source.extensions["lean-lang.org/refinements"]])),directFinContract);
}

/**
 * Extract an immutable inline PHP or Perl caller without executing its JavaScript test module.
 *
 * @param host - PHP or Perl caller language.
 * @param source - Original host test containing its inline application.
 * @param expected - SHA-256 of the approved caller.
 */
export function readDirectFinScript(host,source,expected)
{
	assert.ok(["php","perl"].includes(host));const tick=String.fromCharCode(96),head="const "+host+"FinConsumer = () => "+tick;
	const bodies=source.split(head);assert.equal(bodies.length,2);const end=bodies[1].indexOf(tick);
	assert.ok(end>0 && bodies[1].slice(end,end+2)===tick+";");const raw=bodies[1].slice(0,end);
	assert.ok(raw.endsWith("\n")&&!raw.includes("${"));assert.deepEqual([...new Set(raw.match(/\\./gu))],["\\\\"]);
	const bytes=Buffer.from(raw.replaceAll("\\\\","\\"));assert.equal(sha256(bytes),expected);return bytes;
}

/**
 * Read the immutable fixture, the independent review and the executable public callers.
 *
 * @param checkout - Immutable release checkout.
 * @param repair - Select the repaired release and its updated helper inputs.
 */
export async function directFinInputs(checkout,repair=false)
{
	const git=(...args)=>execFileSync("git",args,{cwd: checkout}),load=p=>import(pathToFileURL(join(checkout,p)).href);
	const product=repair?workshopPackageProduct:corpusCandidate;
	assert.equal(git("rev-parse","HEAD").toString().trim(),product);
	assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	assert.deepEqual(git("ls-tree","-r","--name-only","HEAD","--",fixture).toString().trim().split("\n"),files.map(f=>fixture+"/"+f));
	const sources={};
	for(const p of repair?[...paths,"tests/helpers/pkg-config-arguments.mjs"]:paths)
	{
		const bytes=git("show",product+":"+p);assert.deepEqual(bytes,await readFile(join(checkout,p)));sources[p]=sha256(bytes);
	}
	assert.equal(sha256(canonicalJson(sources)),repair?repairedDirectFinSources:directFinSources);
	const {nativeFinReviewedIr}=await load("tests/helpers/reviewed-fin-fixture.mjs"),review=nativeFinReviewedIr();
	assert.equal(sha256(canonicalJson(review)),directFinReview);checkDirectFinDeclarations(review);
	const {nativeFinConsumer}=await load("tests/helpers/native-fin-consumers.mjs");
	for(const profile of Object.keys(directFinCallers))assert.equal(sha256(nativeFinConsumer(profile)),directFinCallers[profile]);
	return {load,sources,review,nativeFinConsumer};
}

/**
 * Configure the exact original author project; the review is never generated from the producer's output.
 *
 * @param checkout - Immutable release checkout.
 * @param project - Empty destination for the independently built Lean author project.
 * @param route - Ordinary source or the separately reviewed binding.
 * @param review - Approved original binding used only for the reviewed route.
 * @param targets - Package targets requested by the downstream consumers.
 */
export async function configureDirectFin(checkout,project,route,review,targets=["c","cpp"])
{
	assert.ok(directFinRoutes.includes(route));await mkdir(project);
	for(const f of files)await cp(join(checkout,fixture,f),join(project,f));
	const settings=Array.isArray(targets)?Object.fromEntries(targets.map(t=>[t,{name: "native-fin",version: "1.0.0"}])):targets;
	assert.ok(Object.keys(settings).length);if(Array.isArray(targets))assert.equal(Object.keys(settings).length,targets.length);
	const cfg={schemaVersion: 1,modules: ["NativeFin"],targets: settings};
	await writeFile(join(project,"lean-bridge.exports.json"),canonicalJson(cfg),{flag: "wx"});
	if(route==="reviewed-ir")await writeFile(join(project,"api.binding-ir.json"),canonicalJson(review),{flag: "wx"});
	return cfg;
}
