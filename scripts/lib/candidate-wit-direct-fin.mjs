/** @file Exact Wasmtime public caller and the matched, WIT-safe author project used by the original fixture. */
import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {checkDirectFinDeclarations,directFinInputs} from "./candidate-direct-fin.mjs";
import {portableFinOutput} from "./candidate-direct-fin-portable.mjs";
const host="wit-wasi",hash=x=>sha256(canonicalJson(x));
export const witFinHosts={[host]: {target: host}},witFinSettings=Object.fromEntries(["c",host].map(k=>[k,{name: "nativefin",version: "1.0.0"}]));
export const witFinReview="5528ea263986222781a7333625e826bc0930dabb1fbc1cf6255796c15a439fff",witFinOriginal="f73d7d497e9c3649cf8db213c80992fcf49ecab1ba04655175d324d6c327532a",witFinBoundary="9c5cecc37e685804d197ffc6c54da4071452d16b4e19a3a2f2368b6f0b171579";
export const witFinSources="70c5f691e6e77ce23883bf602a78d28a387b25fffad3fea92a0886309e90c568";
export const witFinTrees={"ordinary-source": "d9377465752de9cbf24bbd8c7c640f9da4618c1a14e9bc0aae963cc117f721ef","reviewed-ir": "0bef2cecb92c61b958a1c3ba620318711e1c824af800d95fb71b186df386370f"};
export const witFinSymbols=["impossible","label","mirror","only","succ-huge","twice","wrap"];
/**
 * Prepare the original WIT bounded-value project.
 *
 * @param root - Root directory for this isolated replay.
 */
export async function prepareWitFinAuthor(root)
{
	await writeFile(join(root,"lakefile.toml"),'name = "nativefin"\nversion = "1.0.0"\n[[lean_lib]]\nname = "NativeFin"\n');
	await writeFile(join(root,"package.json"),'{"name":"nativefin","version":"1.0.0","license":"MIT"}\n');
}
/**
 * Recover the unmodified program used for the Fin checks.
 *
 * @param source - Original source or archive input.
 */
export function originalWitFinProgram(source)
{
	const tick=String.fromCharCode(96),s=source.split("const witFinConsumer = () => "+tick);assert.equal(s.length,2);
	const end=s[1].indexOf("\n"+tick+";");assert.ok(end>0);const raw=s[1].slice(0,end+1),variable="$"+"{huge}";
	assert.deepEqual(raw.match(/\$\{[^{}]+\}/gu),[variable,variable,variable]);assert.deepEqual([...new Set(raw.match(/\\./gu))],["\\\\"]);
	const bytes=Buffer.from(raw.replaceAll(variable,String(2n**70n)).replaceAll("\\\\","\\"));assert.equal(sha256(bytes),witFinOriginal);return bytes;
}
/**
 * Collect the WIT Fin author and caller inputs.
 *
 * @param checkout - Path to the immutable producer checkout.
 */
export async function witDirectFinInputs(checkout)
{
	const {load,sources}=await directFinInputs(checkout),{reviewedScalarHostIr}=await load("tests/helpers/reviewed-scalar-host-fixture.mjs");
	const review=reviewedScalarHostIr("nativefin");checkDirectFinDeclarations(review);assert.equal(hash(review),witFinReview);
	const paths=["tests/wit-fin.test.mjs","tests/helpers/reviewed-scalar-host-fixture.mjs","tests/helpers/type-corpus-wit.mjs","tests/helpers/type-corpus-wit-evidence.mjs","tests/helpers/type-corpus-wit-source.mjs","scripts/download-pinned-release-asset.sh"];
	for(const p of paths)sources[p]=sha256(await readFile(join(checkout,p)));
	const source=originalWitFinProgram(await readFile(join(checkout,paths[0]),"utf8")),bounds=await readFile(new URL("../../tests/fixtures/candidate-direct-fin/bounds-wit.c",import.meta.url));
	assert.equal(sha256(bounds),witFinBoundary);return {load,sources,review,client: {[host]: source},bounds: {[host]: bounds}};
}
/**
 * Check the public exports in the generated WIT document.
 *
 * @param document - Generated WIT interface document.
 */
export function checkWitFinExports(document)
{
	for(const name of ["native","api"])
	{const matches=document.interfaces.filter(i=>i.name===name);assert.equal(matches.length,1,name);assert.deepEqual(Object.keys(matches[0].functions).sort(),witFinSymbols);}
	return witFinSymbols;
}
/**
 * Verify the installed bounded-value results on the WIT host.
 *
 * @param profile - Selected host and toolchain profile.
 * @param client - Downstream application under test.
 */
export function witDirectFinObserved(profile,client)
{
	assert.equal(profile,host);assert.deepEqual(client.rows.map(x=>[x.id,x.source]),[["original",witFinOriginal],["boundary",witFinBoundary]]);
	const observations=client.rows.map(row=>{
		const expected=row.id==="original"?{hostVersion: "42.0.1",checks: 2027,rejections: 1013,results: []}:{hostVersion: "42.0.1",checks: 14,rejections: 0,results: [portableFinOutput]};
		assert.deepEqual(row.cold,expected);assert.deepEqual(row.relocated,expected);assert.equal(row.coldRuns,2);assert.match(row.record,/^[0-9a-f]{64}$/u);
		return {id: row.id,source: row.source,cold: row.cold,relocated: row.relocated};
	});
	return {archive: client.archive,observations};
}
