/** @file Grant five nullable PHP positions per author route, independently for native and Wasm. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {phpHostNullNativeConsumer,phpHostNullNativeRequest,phpHostNullWasmConsumer,phpHostNullWasmRequest} from "../../tests/helpers/php-host-null-fixture.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {scriptingPositions} from "./candidate-scripting-null-author.mjs";

const hosts=["php-native","php-wasm"],routes=["ordinary-source","reviewed-ir"],modes=["weak","strict"];
const positive=n=>Number.isSafeInteger(n) && n>0,hash=x=>assert.match(x,/^[0-9a-f]{64}$/u);
const origin={verifier: "fbf97b6105ffeb749fbd6269cc648913ee89f8bb",run: 48154452221,job: 147789953477};
/**
 * A verified CLI release is not evidence for the embedded PHP interpreter (or vice versa).
 *
 * @param exact - Matrix coordinates; not mutated if a supplied receipt is incomplete.
 * @param ledger - Source- and upload-pinned release ledger.
 * @param read - Canonical compact receipt reader.
 */
export function addPhpNullCells(exact,ledger,read)
{
	const pins=ledger.phpHostNull;if(!pins) return 0;
	const pending=new Map(),seenUploads=new Set();
	for(const [host,pin] of Object.entries(pins))
	{
		assert.ok(hosts.includes(host));const wasm=host==="php-wasm",suite="php-host-null-"+(wasm?"wasm":"native");
		const raw=read(suite),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
		assert.deepEqual([r.schemaVersion,r.candidate,ledger.candidate,r.verifier,r.profile,r.scope],[1,corpusCandidate,corpusCandidate,origin.verifier,host,suite]);
		assert.deepEqual([r.hosted.run,r.hosted.job,r.hosted.attempt],[origin.run,origin.job,1]);assert.ok(["success","failure"].includes(r.hosted.conclusion));
		assert.deepEqual([r.hosted.upload,r.hosted.bytes,r.hosted.digest],[pin.upload,pin.bytes,pin.digest]);assert.ok(positive(pin.voComment) && positive(pin.upload) && positive(pin.bytes) && pin.bytes<=(wasm?185:230)*1024**2);
		assert.ok(!seenUploads.has(pin.upload));seenUploads.add(pin.upload);assert.match(pin.digest,/^sha256:[a-f0-9]{64}$/u);
		hash(r.log);assert.equal(r.log,pin.log);hash(r.comparison);assert.equal(r.comparison,pin.comparison);
		assert.equal(r.reviewSha,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");
		assert.deepEqual(r.records.map(v=>v.pass),["first","second"]);for(const v of r.records) for(const key of ["tap","report","comparison"]) hash(v[key]);
		assert.deepEqual(r.rows.map(v=>v.route),routes);const [a,b]=r.rows;assert.equal(a.runtime,b.runtime);
		for(const k of ["receipt","tree","binding","model"]) assert.notEqual(a[k],b[k]);
		for(const row of r.rows)
		{
			for(const k of ["receipt","tree","runtime","model","binding","host"]) hash(row[k]);
			const emit=wasm?phpHostNullWasmConsumer:phpHostNullNativeConsumer;
			assert.deepEqual(row.sources,Object.fromEntries(modes.map(m=>[m,sha256(emit(m,row.route))])));
			assert.equal(row.checks,wasm?214:215);
			for(const p of row.packages)
			{
				assert.equal(p.target,host);assert.equal(p.runtimeIdentity,row.runtime);
				assert.equal(p.artifacts.length,1);assert.ok(positive(p.artifacts[0].bytes));hash(p.artifacts[0].sha256);
			}
			if(wasm)
			{
				assert.equal(row.packages.length,3);const pick=role=>row.packages.find(p=>p.role===role);
				const rt=pick("runtime"),app=pick("component"),api=pick("api"),coord=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version});
				assert.deepEqual([rt.name,app.name,api.name],["@lean-bridge/php-wasm-copied-runtime","host-null-demo-wasm","host-null-demo/wasm"]);
				assert.deepEqual(rt.requires,[]);assert.deepEqual(app.requires,[coord(rt)]);assert.deepEqual(api.requires,[coord(rt),coord(app)]);
				assert.deepEqual(row.requests,Object.fromEntries(["composer","embedded"].map(k=>[k,sha256(phpHostNullWasmRequest(k,row.route))])));
				for(const k of ["observations","component","loader","node","browser"]) hash(row[k]);
				assert.equal(Object.keys(row.libraries).length,2);for(const lib of Object.values(row.libraries))
				{hash(lib.sha256);assert.ok(positive(lib.bytes));}
			}
			else
			{
				assert.equal(row.packages.length,1);const [p]=row.packages;assert.deepEqual([p.name,p.role,p.runtimeDelivery,p.requires],["host-null-demo/api","component","embedded",[]]);
				assert.equal(row.rejections,30);assert.equal(row.request,sha256(phpHostNullNativeRequest(row.route)));hash(row.inner);hash(row.composer);
				assert.equal(Object.keys(row.libraries).length,4);Object.values(row.libraries).forEach(hash);
			}
			for(const pos of scriptingPositions)
			{
				const key=[host,"host-null",row.route,pos].join("/");assert.ok(!exact.has(key) && !pending.has(key),key);
				pending.set(key,{evidence: suite,voComment: pin.voComment});
			}
		}
	}
	assert.equal(pending.size,Object.keys(pins).length*10);
	for(const [key,v] of pending) exact.set(key,v);return pending.size;
}
