/** @file Verify downstream field calls against their source, two runtime locations and original package. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {exchangeTargets} from "./candidate-exchange-placements.mjs";

export const fieldConsumers={jvm: ["java","kotlin"],dotnet: ["dotnet"],php: ["php-native"]};
export const fieldFiles={java: "Fields.java",kotlin: "Fields.kt",dotnet: "Fields.cs","php-native": "fields.php"};
export const fieldOrigin={verifier: "371b8a632e7b366e645249bce328dc81960c11f1",run: 48167240672,job: 147835288288};
export const managedDonorDigest="91971b32796a29d4302e2cbd5cfd1afca0524e6799414e0ec918cb6dbfe6483d";
const witnesses={
	java: ["new TariffInput(x -> 40 + x + ++hits[0])","stale(10, () -> dead.invoke(2))","Api.makeTariff(base).quote()","source.asCallback(), (q,n)","views[1] = q.retain(); return q.invoke(n);","stale(4, () -> views[0].invoke(1))","check(e == marker)","return kept;","OwnedCallbacks.withRecovery(choose, fallback)"]
	, kotlin: ["TariffInput(quote = { n -> 40 + n + (++hits) })","stale(10) { f.invoke(2) }","Api.makeTariff(base).quote.use","Api.visitApplicationQuote(source.asCallback()","view=q; kept=q.retain(); q.invoke(n)","stale(4) { view.invoke(1) }","exceptionOrNull() === marker","check(n == 9L); f","OwnedCallbacks.withRecovery(choose,fallback)"]
	, dotnet: ["new TariffInput(n => 40 + n + ++hits)","Stale(10, () => dead.Invoke(2))","Api.MakeTariff(value).Quote","Api.VisitApplicationQuote(source.AsCallback","view=q; kept=q.Retain(); return q.Invoke(n);","Stale(4, () => view.Invoke(1))","ReferenceEquals(e,marker)","return kept;","OwnedCallbacks.WithRecovery(choose,fallback)"]
	, "php-native": ["new TariffInput(function(int $n) use (&$hits)","stale(10,fn()=>$dead(2))","make_tariff($base)->quote","visit_application_quote($source,function($q,$n)","$view=$q; $kept=$q->retain(); return $q($n);","stale(4,fn()=>$view(1))","check($e===$marker)","return $kept;","with_recovery($choose,$fallback)"]
};
/**
 * Distinguish a live host callback in a field from a borrowed or leased Lean-created closure.
 *
 * @param host - Language whose source actually ran.
 * @param text - Original standalone program, retrieved from its pinned verifier commit.
 */
export function managedFieldSites(host,text)
{
	assert.ok(Object.hasOwn(witnesses,host));for(const s of witnesses[host]) assert.ok(text.includes(s),host+" missing "+s);
	return ["callback/field","closure/field","closure/parameter","closure/callback-parameter","closure/callback-result"];
}
/**
 * Compare actual observations on each side of relocation with independently calculated arithmetic.
 *
 * @param h - Host profile.
 * @param f - Compiled/runtime observations from a single route and language.
 * @param p - Original managed release and package entries for this route.
 * @param donor - Accepted exchange receipt.
 * @param sources - Complete language-specific source identities.
 */
export function checkManagedFieldCalls(h,f,p,donor,sources)
{
	assert.equal(f.program,sources[h]);const hash=s=>assert.match(s,/^[0-9a-f]{64}$/u);hash(f.program);
	assert.equal(f.runs.length,2);assert.equal(f.runs[0],f.runs[1]);assert.ok(f.runs[0].endsWith("\n"));
	const cases=f.runs[0].trimEnd().split("\n").map(line=>{assert.match(line,/^(0|[1-9]\d*)(,(0|[1-9]\d*)){6}$/u);return line.split(",").map(Number);});
	const expected=[0n,40n,4294967294n].map(n=>[Number(n),43,44,2,...[2n,3n,4n].map(k=>Number(BigInt.asUintN(32,n+k)))]);
	assert.deepEqual(cases,expected);
	if(h==="java" || h==="kotlin")
	{
		hash(f.compiled);assert.equal(f.modules,"java.base@22.0.2");
		assert.deepEqual(f.jars,donor.callers.jvm.facts[p.route][h].hostFacts.deployed);assert.equal(f.jars["tariff-quotes-1.0.0.jar"],p.packages.maven.archive);
	}
	else if(h==="dotnet")
	{hash(f.compiled);hash(f.runtime);}
	else
	{assert.equal(h,"php-native");for(const k of ["runtime","composer","lock"]) hash(f[k]);}
	return cases;
}
/**
 * Join source, calls and previous package replay. A completed sibling never qualifies an absent host.
 *
 * @param record - Original unmodified client JSON.
 * @param group - Independently selected toolchain group.
 * @param donor - Already authenticated package receipts.
 * @param sources - Source hashes of the verifier commit, not values taken from the client result.
 */
export function checkManagedFieldReport(record,group,donor,sources)
{
	assert.ok(Object.hasOwn(fieldConsumers,group));assert.equal(sha256(canonicalJson(donor)),managedDonorDigest);
	assert.deepEqual([record.schemaVersion,record.candidate,record.verifier,record.group,record.original,record.sources],[1,corpusCandidate,fieldOrigin.verifier,group,managedDonorDigest,sources]);
	checkManagedFieldRows(record,group,donor,sources);
}

/**
 * Apply the same installed calls and relocation checks after authenticating either release producer.
 *
 * @param record - Field client's own report.
 * @param group - One of the managed toolchains.
 * @param donor - Independently replayed exact package sets and exchange callers.
 * @param sources - Digests of the expected public programs.
 */
export function checkManagedFieldRows(record,group,donor,sources)
{
	assert.deepEqual(Object.keys(record.rows).sort(),["ordinary","reviewed"]);
	for(const [route,row] of Object.entries(record.rows))
	{
		const p=donor.packed[route],hosts=fieldConsumers[group];assert.deepEqual(Object.keys(row.facts).sort(),hosts);
		assert.deepEqual([row.tree,row.receipt,row.component,row.archive],[p.tree,p.receipt,p.component,p.packages[exchangeTargets[hosts[0]]].archive]);
		for(const h of hosts) checkManagedFieldCalls(h,row.facts[h],p,donor,sources);
		if(group==="jvm") assert.notEqual(row.facts.java.compiled,row.facts.kotlin.compiled);
	}
}
