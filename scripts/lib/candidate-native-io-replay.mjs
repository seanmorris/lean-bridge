/** @file Reconstruct a producer comparison from two builds, their installed reports and the shipped packages. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { checkNativeIoPass,nativeIoSuites } from "./candidate-native-io.mjs";
import { ioProducer } from "./candidate-native-io-origin.mjs";
import { inspectNativeIoPackage } from "./candidate-native-io-package.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";

// This verifier replays the original candidate, not the checkout running it.
const candidateLeanCommit = "f3b06c705e6c85f5314019d5d3baab0fec5b580c";
export const nativeIoCallers={
	"journal-c": "15bbb0c9f1a7a7a1b1d407f3eb3e691a3acb794e53fdf736efc39859645b2969"
	, "journal-cpp": "7bdd844574dc356d0642c39393a7c0d49bed72d6c8cd4c448fcc84b910810998"
	, "journal-python311": "24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b"
	, "journal-python312": "24e2400c59d7f1f9f0b1f22f74a087a75369796f6aab57c8f7f005a4b81a9d0b"
	, "journal-rust": "4cd067ea2b0a387b7a5e114bef05398c152d72b8965b4ebd64bf57acc2cc5330"
	, "workshop-c": "14a558ee2c82fafcdab0d0899563334e80a69d6bf723ac6a0858a43d68bf1c13"
	, "workshop-cpp": "ffabb4833d7e97ffc085724fbd2ab303a629567e7c39b5ace95c1fa8ba0f8221"
};
/**
 * Require the advertised toolchain, including both floors for their separate Python uploads.
 *
 * @param suite - Hosted selection.
 * @param t - Producer tool versions.
 */
export function checkIoTools(suite,t)
{
	assert.ok(Object.hasOwn(nativeIoSuites,suite));const target=nativeIoSuites[suite];
	assert.match(t.node,/^v22\.\d+\.\d+$/u);assert.equal(t.lean,"Lean (version 4.32.2, x86_64-unknown-linux-gnu, commit "+candidateLeanCommit+", Release)");assert.equal(t.glibc,"glibc 2.39");
	assert.match(t.cc,/^cc \(Ubuntu /u);assert.match(t.cxx,/^c\+\+ \(Ubuntu /u);assert.match(t.cmake,/^cmake version \d+\./u);
	const extra=target==="pypi" ? ["python"] : target==="cargo" ? ["rust","cargo"] : [];
	assert.deepEqual(Object.keys(t).sort(),["cc","cxx","node","lean","glibc","cmake",...extra].sort());
	if(target==="pypi") assert.equal(t.python,suite.endsWith("311") ? "Python 3.11.18" : "Python 3.12.16");
	if(target==="cargo")
	{assert.match(t.rust,/^rustc 1\.90\.0 /u);assert.match(t.cargo,/^cargo 1\.90\.0 /u);}
}

/**
 * Replay one authenticated upload. No status or comparison emitted by the builder is trusted by itself.
 *
 * @param root - Unpacked original.
 * @param suite - Hosted selection.
 * @param events - Timestamp-stripped lines from the terminal job log.
 * @param original - Reader for files at the pinned candidate commit.
 */
export async function replayNativeIo(root,suite,events,original)
{
	const first=join(root,"first"),second=join(root,"second"),file=(...p)=>readFile(join(root,...p));
	const tools=await file("toolchain.json"),versions=JSON.parse(tools);checkIoTools(suite,versions);assert.equal(tools.toString(),canonicalJson(versions));
	const facts=await checkNativeIoPass(first,suite,original);assert.equal(facts.source,nativeIoCallers[suite]);
	assert.deepEqual(await checkNativeIoPass(second,suite,original,first),facts);
	if(suite==="journal-rust")
	{
		const lock=sha256(original("src/backends/rust/sync-component.lock"));
		assert.deepEqual(events.filter(e=>e.startsWith("Offline registry ready: ")),["Offline registry ready: 14 third-party crates; candidate lock "+lock]);
	}
	const comparison=await file("comparison.json");assert.equal(comparison.toString(),canonicalJson({candidate: corpusCandidate,verifier: ioProducer(suite).verifier,toolchain: sha256(tools),...facts}));
	assert.deepEqual(events.filter(e=>e.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(comparison)]);
	const originals={},packages=[];
	for(const pass of ["first","second"])
	{
		const raw=await file(pass,"observations.json"),obs=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(obs));assert.equal(sha256(raw),facts.observations);
		const result=originals[pass]={observations: sha256(raw)};
		if(suite.startsWith("workshop-")) for(const phase of ["build","replay"])
		{
			result[phase]={tap: sha256(await file(pass,phase+".tap"))};
			for(const route of ["ordinary","reviewed"])
			{
				const bytes=await file(pass,phase+"-observations",route+".json");assert.equal(bytes.toString(),canonicalJson(obs[route]));
				result[phase][route]=sha256(bytes);
			}
		}
	}
	for(const row of facts.routes) packages.push(await inspectNativeIoPackage(join(first,"handoffs",row.route),suite,facts.target,row));
	return {comparison: sha256(comparison),toolchain: sha256(tools),versions,originals,packages,...facts};
}
