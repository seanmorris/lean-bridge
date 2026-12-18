/** @file Pin the original downstream Fin callers, separately authored contract and common value transcript. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinInputs} from "./candidate-direct-fin.mjs";

export const directPortable={
	python: {target: "pypi",ext: "py",checks: 2032,source: "1a0d02c4546e18f33ba40dd3d5cb565d9340606a5324022a1441df79952545fc"}
	, ruby: {target: "rubygems",ext: "rb",checks: 2029,source: "40d6b24387d8e90fe082af78953519874c4a1201db68707edc98eabf736522f4"}
	, rust: {target: "cargo",ext: "rs",checks: 2021,source: "1b59577fcdce7738427960545e661a9642ac5ef5d57b9f1c088b29d48bd77995"}
};
export const portableFinReview="95c70a9b79f4f4cce574b9d7ce8a3f1dcb32519448820cd52b40a371fd1ecd4c";
export const portableFinSources="3ac6e383fe2f80d45446a38ac832c0067b9314e4e5790e0fe3b8ff9921224950";
export const repairedPortableFinSources="2a53f9f93cdda730385cbff13c6c5e61fc0bec5cbd15a7604c831db093c26ea4";
export const portableFinTrees={
	"ordinary-source": "99679a1e09c54384c27b7bc5cc352d6dd18cd4de9785dec78b353d5f8c3b12ba"
	, "reviewed-ir": "c8fd47f24ec57c2fb768d947a7d6bfcad68b17e9f69a42175a3dc5390b5d60c6"
};
export const portableFinBoundCallers={python: "be414475fda62e99e07f83a1522ba97e201249b398d68c0d8d72a3b7077fe0e0",ruby: "027d28f5f31bda900d8bfcc8a5b7e78a80d26074d22a130d1d993a7d2364c0ea",rust: "015be379d312f30d588c27e0fa4de6469211b1b33b85e6d61dc96b5b4755d6f1"};
export const portableFinOutput="direct-fin: 7 0 1180591620717411303423 slot:14\n";

/**
 * The historical Ruby test keeps its caller inline. Extract its literal bytes, without evaluating the test.
 *
 * @param text - Original test source containing the public Ruby client.
 */
export function readDirectRubyCaller(text)
{
	const match=[...text.matchAll(/^const rubyFinConsumer = \(\) => `([^`]+\n)`;/gmu)];assert.equal(match.length,1);
	const src=match[0][1];assert.equal(sha256(src),directPortable.ruby.source);return src;
}

/**
 * Read a single original caller without requiring a Lean build or a Git executable in a downstream host.
 *
 * @param checkout - Immutable release checkout.
 * @param load - Load the public caller helper from that checkout.
 * @param profile - Python, Ruby or Rust consumer.
 */
export async function portableFinCaller(checkout,load,profile)
{
	assert.ok(Object.hasOwn(directPortable,profile));
	const text=profile==="ruby"?readDirectRubyCaller(await readFile(join(checkout,"tests/ruby-fin.test.mjs"),"utf8"))
		:(await load("tests/helpers/"+profile+"-fin-consumers.mjs"))[profile+"FinConsumer"]();
	assert.equal(sha256(text),directPortable[profile].source);return text;
}

/**
 * Read the immutable candidate's actual public applications before attempting any build.
 *
 * @param checkout - Immutable release checkout.
 * @param repair - Select the repaired release and its updated helper inputs.
 */
export async function directPortableInputs(checkout,repair=false)
{
	const {load,sources}=await directFinInputs(checkout,repair);
	const {reviewedScalarHostIr}=await load("tests/helpers/reviewed-scalar-host-fixture.mjs"),review=reviewedScalarHostIr();
	assert.equal(sha256(canonicalJson(review)),portableFinReview);checkDirectFinDeclarations(review);
	const raw=f=>readFile(join(checkout,f));
	for(const p of [
		"tests/ruby-fin.test.mjs"
		, "tests/python-fin.test.mjs"
		, "tests/rust-fin.test.mjs"
		, "tests/helpers/reviewed-scalar-host-fixture.mjs"
		, "tests/helpers/python-fin-consumers.mjs"
		, "tests/helpers/rust-fin-consumers.mjs"])
		sources[p]=sha256(await raw(p));
	const client={},bounds={};
	for(const [h,{source,ext}] of Object.entries(directPortable))
	{
		client[h]=await portableFinCaller(checkout,load,h);assert.equal(sha256(client[h]),source);
		bounds[h]=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds."+ext,import.meta.url));
		assert.equal(sha256(bounds[h]),portableFinBoundCallers[h]);
	}
	assert.equal(sha256(canonicalJson(sources)),repair?repairedPortableFinSources:portableFinSources);
	return {load,sources,review,client,bounds};
}
