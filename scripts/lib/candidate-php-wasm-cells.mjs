/** @file Join only authenticated PHP-Wasm positions, never multiplying across engines or loading arrangements. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";
import { corpusCandidate } from "./candidate-npm-corpus.mjs";
import { installedSuiteLanes } from "./candidate-installed-origin.mjs";
import { directIdentityPositions } from "./candidate-callable-identity.mjs";
import { expectedCallableScopes } from "./candidate-callable-join.mjs";
import { payloadFields } from "./candidate-structured-payload-fields.mjs";

const tests={
	"php-wasm-compounds": "82950af4da92d35d537aaeb502b5adf2692876e921be0564fa18f7f8c2dbca00"
	, "php-wasm-callables": "d65b1d5f42223f51efea09bc3f077e2d7338e24de0f98992b8bccc1043d7573e"
	, "php-wasm-structured-callables": "6069edf02bae9eaba56da048f23872b25bc8f0ae8e8cb575b344d4d7654b9dd9"
};
const paths=["ordinary-source","reviewed-ir"],hash=h=>assert.match(h,/^[0-9a-f]{64}$/u),positive=n=>Number.isSafeInteger(n) && n>0;

/**
 * Validate all selected suites before changing the caller's map. An omitted
 * sibling earns no positions, even when the hosting job passed.
 *
 * @param exact - Existing candidate positions.
 * @param ledger - Reviewed digest and VO signoff for each accepted original.
 * @param read - Reader for the exact compact receipt bytes.
 */
export function addPhpWasmCells(exact,ledger,read)
{
	const pins=ledger.phpWasmCorpus??{},pending=new Map(),uploads=new Set(),lane=installedSuiteLanes.phpWasm;
	assert.ok(Object.keys(pins).every(k=>Object.hasOwn(tests,k)));
	for(const [suite,test] of Object.entries(tests))
	{
		const pin=pins[suite];if(!pin) continue;
		const raw=read(suite),r=JSON.parse(raw),h=r.hosted,fixture=suite.slice(9),scope=expectedCallableScopes(true)[fixture],structured=fixture==="structured-callables",primitive=fixture==="callables";
		assert.equal(sha256(raw),pin.sha256);assert.equal(ledger.candidate,corpusCandidate);
		assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.suite,r.verifier,r.run,r.job,r.test],[1,lane.scope,corpusCandidate,suite,lane.verifier,lane.run,lane.job,test]);
		assert.deepEqual([h.upload,h.digest,h.attempt],[pin.upload,pin.digest,1]);assert.match(h.digest,/^sha256:[0-9a-f]{64}$/u);hash(r.log);hash(r.comparison);
		assert.ok(["success","failure"].includes(h.conclusion) && positive(h.bytes) && h.bytes<=lane.maxMiB*1024**2 && positive(h.upload) && !uploads.has(h.upload) && positive(pin.voComment));uploads.add(h.upload);
		assert.deepEqual(Object.keys(r.originals).sort(),["first","second"]);
		for(const pass of Object.values(r.originals))
		{
			hash(pass.tap);hash(pass.report);
		}
		const claims=[...scope];assert.deepEqual(r.positions.scope.map(s=>[s.shape,s.positions]),scope);
		assert.deepEqual(Object.keys(r.positions).sort(),structured ? ["fields","scope"] : primitive ? ["identity","scope"] : ["scope"]);
		if(primitive)
		{
			assert.deepEqual(r.positions.identity,directIdentityPositions);for(const [k,v] of Object.entries(directIdentityPositions)) claims.push([k,[v.position]]);
		}
		if(structured)
		{
			assert.deepEqual(r.positions.fields,{record: "lean:Structured.Payload",export: "lean:Structured.callRecord",fields: payloadFields});
			for(const {shape} of payloadFields) claims.push([shape,["field"]]);
		}
		assert.deepEqual(r.rows.map(x=>x.path),paths);assert.deepEqual(Object.keys(r.routes).sort(),paths);
		const coordinate=p=>({ecosystem: p.ecosystem,name: p.name,version: p.version}),componentHashes=new Set(),runtimeHashes=new Set();
		for(const row of r.rows)
		{
			const f=r.routes[row.path]; for(const value of [row.receipt,row.model,row.binding,row.sourceTree,row.set,row.runtime,f.component,f.loader,f.observations,f.tools.node,f.tools.browser]) hash(value);
			assert.deepEqual(Object.keys(f.sources).sort(),["strict","weak"]);assert.notEqual(f.sources.strict,f.sources.weak);Object.values(f.sources).forEach(hash);
			assert.deepEqual(Object.keys(f.tools.host).sort(),["PhpNode.mjs","PhpWeb.mjs","package.json"]);Object.values(f.tools.host).forEach(hash);
			assert.deepEqual(Object.keys(f.programs).sort(),fixture==="compounds" ? ["browser.mjs","driver.mjs","node.mjs"] : ["browser.mjs","driver.mjs","entry.mjs","index.html","node.mjs"]);
			Object.values(f.programs).forEach(hash);assert.match(f.browserVersion,/^\d+\.\d+\.\d+\.\d+$/u);
			const slug=structured ? "structured" : fixture;
			assert.deepEqual(row.packages.map(p=>p.role),["api","runtime","component"]);const [api,provider,app]=row.packages;
			assert.deepEqual([api.ecosystem,api.name,api.version,provider.ecosystem,provider.name,app.ecosystem,app.name,app.version],["composer","lean-bridge-"+slug+"/wasm","1.0.0","npm","@lean-bridge/php-wasm-copied-runtime","npm","lean-bridge-"+slug+"-wasm","1.0.0"]);
			assert.deepEqual(app.requires,[coordinate(provider)]);assert.deepEqual(api.requires,[coordinate(provider),coordinate(app)]);assert.deepEqual(provider.requires,[]);
			for(const p of row.packages)
			{
				assert.deepEqual([p.profile,p.target,p.runtimeIdentity],["php-wasm-copied-v1","php-wasm",row.runtime]);assert.equal(p.artifacts.length,1);
				const [a]=p.artifacts; hash(a.sha256);assert.ok(positive(a.bytes));assert.match(a.path,/^packages\/php-wasm\/archives\/[\w.-]+\.(?:tgz|zip)$/u);
			}
			componentHashes.add(app.artifacts[0].sha256);runtimeHashes.add(provider.artifacts[0].sha256);
			const libs=Object.entries(f.libraries);assert.equal(libs.length,2);
			assert.ok(libs.some(([k])=>k.startsWith("php8.4-lb_")) && libs.some(([k])=>k.startsWith("liblean_bridge_php_wasm_copied_")));
			for(const [k,v] of libs)
			{
				assert.ok(k.endsWith(".so") && positive(v.bytes));hash(v.sha256);
			}
			assert.ok(positive(f.checks) && f.checks>(structured ? 100000 : primitive ? 50000 : 40000));
			const calls=["node/embedded","node/composer","chromium/bundled"].flatMap(k=>["startup","lazy"].flatMap(l=>["weak","strict"].map(mode=>[...k.split("/"),l,mode,f.checks])));
			assert.deepEqual(row.calls,calls);
			for(const [shape,ps] of claims) for(const p of ps)
			{
				const id=["php-wasm",shape,row.path,p].join("/"),prior=exact.get(id)??pending.get(id);
				if(!prior) pending.set(id,{evidence: suite,voComment: pin.voComment});
				else assert.ok(structured && prior.evidence==="php-wasm-compounds" && ["tuple","option","result"].includes(shape) && ["parameter","result"].includes(p),"Unexpected overlap: "+id);
			}
		}
		assert.equal(componentHashes.size,2);assert.equal(runtimeHashes.size,1);
	}
	for(const [id,v] of pending) exact.set(id,v);return pending.size;
}
