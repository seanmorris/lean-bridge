/** @file Keep named-install and semantic failures visible even when two builds agree. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import test from "node:test";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {copiedEngineIntegrity} from "../../scripts/lib/candidate-zend-npm-install.mjs";
import {corpusCandidate} from "../../scripts/lib/candidate-npm-corpus.mjs";
import {ticketPackages} from "../../scripts/lib/candidate-zend-ticket-npm.mjs";
import {checkTicketReport,ticketTrees} from "../../scripts/lib/candidate-zend-ticket-reports.mjs";
const name="@example/tariff-quotes",rt="@lean-bridge/php-wasm-copied-runtime",api="example/tariff-quotes";
const version="0.0.0-copied1."+"1".repeat(64);
/**
 * Pack a small manifest used to test npm dependency constraints.
 *
 * @param m - Package manifest.
 */
function pack(m)
{
	const bytes=createDeterministicTarGzFromFiles({sourceDateEpoch: 1,files: [{path: "package/package.json",mode: 0o644,bytes: Buffer.from(JSON.stringify(m))}]});
	return {bytes,name: m.name,version: m.version,sha256: createHash("sha256").update(bytes).digest("hex")};
}
test("Ticket archives require an exact generated runtime dependency and the upstream PHP peer",()=>{
	const manifest={name,version: "1.0.0",dependencies: {[rt]: version},peerDependencies: {"php-wasm": "0.1.0"}};
	const runtime=pack({name: rt,version});
	assert.equal(ticketPackages([pack(manifest),runtime]).length,2);
	for(const mutation of [{dependencies: {}},{dependencies: {[rt]: "*"}},{peerDependencies: {}},{peerDependencies: {"php-wasm": "latest"}},{scripts: {postinstall: "true"}}])
		assert.throws(()=>ticketPackages([pack({...manifest,...mutation}),runtime]));
	assert.throws(()=>ticketPackages([{...pack(manifest),sha256: "0".repeat(64)},runtime]));
});
test("Ticket coverage requires the distinct borrowed/returned serials, recovery, host matrix and default dependency graph",()=>{
	const fact={route: "ordinary"
		, receipt: "1".repeat(64)
		, archives: {api: "2".repeat(64),component: "3".repeat(64),runtime: "4".repeat(64)}
		, caller: "5".repeat(64)
		, driver: "6".repeat(64)
		, apiSha1: "7".repeat(40)
		, npmIntegrity: {component: "test-component",runtime: "test-runtime"}};
	const {receipt,archives,caller,driver,route}=fact;
	const q={scope: "php-wasm-ticket-named-install"
		, candidate: corpusCandidate
		, route
		, tree: ticketTrees[route]
		, receipt
		, archives
		, caller
		, driver
		, npm: {direct: {[name]: "1.0.0"}
			, packages: {[name]: {version: "1.0.0",sha256: archives.component,integrity: fact.npmIntegrity.component,files: 2}
			, [rt]: {version,sha256: archives.runtime,integrity: fact.npmIntegrity.runtime,files: 2}
			, "php-wasm": {version: "0.1.0",sha256: "b363674a16c557719098484d846a4f192a95226dd19b0e3cb244c81c24a73d9e",integrity: copiedEngineIntegrity,files: 2}}}
		, composer: {direct: {[api]: "1.0.0"},packages: {[api]: {version: "1.0.0",shasum: fact.apiSha1},"brick/math": {version: "1.0.0",shasum: "e20e8331979e666b341940339c75f2fb0e9244ea"}}}
		, runs: []};
	for(const strict of [true,false])for(const mode of ["embedded","composer"])for(const loading of ["startup","lazy"])for(const host of ["Node","Chromium"])
		q.runs.push({strict,mode,loading,host,observed: [["0","42","42"],["71","4294967295","4294967295"]]});
	checkTicketReport(q,fact);
	for(const change of [r=>r.runs.pop()
		, r=>{r.runs[1]=r.runs[0];}
		, r=>{r.runs[1].observed[0][1]="800";}
		, r=>{r.runs[0].observed[1][2]="71";}
		, r=>{r.npm.direct[rt]=version;}
		, r=>{r.npm.packages["php-wasm"].integrity="wrong";}
		, r=>{r.npm.packages[name].integrity="wrong";}
		, r=>{r.composer.packages[api].shasum="wrong";}
		, r=>{r.tree=ticketTrees.reviewed;}
		, r=>{r.scope="local-explicit-archive-diagnostic";}]){
		const modified=structuredClone(q);change(modified);assert.throws(()=>checkTicketReport(modified,fact));
		}
});
