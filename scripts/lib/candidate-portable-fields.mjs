/** @file Match installed callable observations to the exact portable release, tools and managed results. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";

export const portableFieldFiles={python: "fields.py",ruby: "fields.rb",rust: "fields.rs"};
export const portableFieldOrigin={verifier: "a80f3d8cc8cf048663281c1e4650d38985606240",run: 48168701828,job: 147840490736};
export const portableDonorDigest="488bef48665b43f547efa3835191e8d989058b831ae82772b9f16d5e4f122192";
export const referenceDigest="6be2e148ed6bf5d945d39e42ca0a021f97a6721f9682881d70af57adce93166a";
const markers={
	python: ["TariffInput(field)","stale(10, lambda: escaped(2))","make_tariff(base).quote as source","visit_application_quote(source, visit, 2)","views.extend((q, q.retain()))","stale(4, lambda: views[0](1))","assert error is marker","return kept","staged_quote(with_recovery(choose, fallback)"]
	, ruby: ["TariffInput.new(quote: ->(n)","stale(10) { escaped.call(2) }","source = Api.make_tariff(base).quote","Api.visit_application_quote(source, visit, 2)","view = q; kept = q.retain; q.call(n)","stale(4) { view.call(1) }","e.equal?(marker)","n == 9; kept","Api.staged_quote(Api.with_recovery(choose, fallback)"]
	, rust: ["TariffInput { quote: |n: u32|","escaped.call(2), Err(Error::CallbackFailed)","let source = make_tariff(base)?.quote","visit(&source, |q,n|","let kept = q.retain()?","view.call(1), Err(Error::Closed)","assert_eq!(s.as_ptr(), original)","Ok(kept.clone())","staged_quote(with_recovery(choose, make_tariff(800)?.quote)"]
};
/**
 * Identify the placements actually exercised by a pinned public program.
 *
 * @param host - Portable runtime.
 * @param source - Contents retrieved from the immutable verifier commit.
 */
export function portableFieldSites(host,source)
{
	assert.ok(Object.hasOwn(markers,host));for(const marker of markers[host]) assert.ok(source.includes(marker),host+" missing "+marker);
	return ["callback/field","closure/field","closure/parameter","closure/callback-parameter","closure/callback-result"];
}
/**
 * Check both release routes and all toolchain floors before crediting any observations.
 *
 * @param record - Original hosted client upload.
 * @param host - Independently selected host.
 * @param donor - Authenticated portable package delivery.
 * @param sources - Pinned caller identities.
 * @param reference - An independently observed and previously accepted managed field result.
 */
export function checkPortableFieldReport(record,host,donor,sources,reference)
{
	assert.ok(Object.hasOwn(portableFieldFiles,host));assert.equal(sha256(canonicalJson(donor)),portableDonorDigest);assert.equal(sha256(canonicalJson(reference)),referenceDigest);
	assert.deepEqual([record.schemaVersion,record.candidate,record.verifier,record.host,record.original,record.sources],[1,corpusCandidate,portableFieldOrigin.verifier,host,portableDonorDigest,sources]);
	checkPortableFieldRows(record,host,donor,sources);
	for(const [route,row] of Object.entries(record.rows))
		for(const floor of row.floors)assert.deepEqual(floor.runs,reference.groups.jvm.rows[route].facts.java.runs);
}
/**
 * Compare the public caller and its relocation to the original installed exchange package and tool.
 *
 * @param record - Field report read from the authenticated upload.
 * @param host - Selected stock downstream host.
 * @param donor - Independently reopened packages, offline Cargo closure and original exchange observations.
 * @param sources - Expected hashes of the committed public field programs.
 */
export function checkPortableFieldRows(record,host,donor,sources)
{
	assert.deepEqual(Object.keys(record.rows).sort(),["ordinary","reviewed"]);
	const target={python: "pypi",ruby: "rubygems",rust: "cargo"}[host],expected=[0n,40n,4294967294n].map(n=>[n,43,44,2,...[2n,3n,4n].map(k=>BigInt.asUintN(32,n+k))].join(",")+"\n").join("");
	for(const [route,row] of Object.entries(record.rows))
	{
		const p=donor.packed[route],pkg=p.packages[target],original=donor.callers[host].facts[route][host].floors;
		assert.deepEqual([row.tree,row.receipt,row.component,row.archive],[p.tree,p.receipt,p.component,pkg.archive]);
		assert.equal(row.floors.length,host==="python"?2:1);assert.equal(row.floors.length,original.length);
		for(const [i,f] of row.floors.entries())
		{
			assert.deepEqual([f.version,f.tool,f.program],[original[i].version,original[i].tool,sources[host]]);assert.deepEqual(f.runs,[expected,expected]);
			if(host==="python") assert.deepEqual(f.details,{python: f.version.replace(/^Python /u,""),dependency: original[i].dependency});
			else if(host==="ruby") assert.deepEqual(f.details,{cache: pkg.archive});
			else
			{
				assert.deepEqual([f.details.vendor,f.details.releaseLock],[donor.vendor[route].archive,donor.vendor[route].lock]);
				for(const k of ["compiled","lock"])assert.match(f.details[k],/^[0-9a-f]{64}$/u);
				assert.equal(f.details.lock,record.rows.ordinary.floors[0].details.lock);
			}
		}
	}
}
