/** @file Require original Node/browser records and an installed strict TypeScript caller for every npm field. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { validateComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";
import { checkFieldOutcome,fieldPackages } from "./candidate-npm-corpus.mjs";
import { checkFieldCalls } from "./candidate-npm-field-positions.mjs";

const hosts=["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"];
const digest=/^[0-9a-f]{64}$/u, paths=["ordinary-source","reviewed-ir"];

/**
 * Link each independently executed field observation only to its own public profile,
 * author path and record member. Duplicate copies, engines and checks create no cells.
 *
 * @param exact - Accepted cell IDs.
 * @param ledger - Candidate commit, VO comment and immutable compact receipt pins.
 * @param read - Loader for canonical receipt bytes.
 */
export function addNpmFieldCells(exact,ledger,read)
{
	const {voComment,...pins}=ledger.npmFields;
	const load=name=>{const b=read(name); assert.equal(sha256(b),pins[name]); return JSON.parse(b);};
	const base=load("npm-field-corpus"), strict=load("npm-field-typescript"), original=load("npm-field-reports");
	assert.equal(base.candidate,ledger.candidate); assert.equal(strict.candidate,ledger.candidate);
	assert.equal(base.hosted.runId,48003335612); assert.equal(base.hosted.artifact.sha256,"42e14ac89314abb07629def14f010f1fc440a5444eb7eac26daa4f7089364c50");
	assert.equal(base.scope,"npm-collection-fields"); assert.deepEqual(base.failures,[]);
	assert.equal(strict.scope,"npm-installed-collection-fields"); assert.equal(strict.base,pins["npm-field-corpus"]);
	assert.equal(strict.verifier,base.verifier); assert.deepEqual(strict.hosted,base.hosted);
	const keys=Object.keys(fieldPackages).sort(), seen=new Set();
	for(const values of [base.results,strict.results,base.originals]) assert.deepEqual(Object.keys(values).sort(),keys);
	for(const pkg of keys)
	{
		const typed=strict.results[pkg], checked=base.results[pkg];
		for(const rows of [typed,checked]) assert.deepEqual(rows.map(r=>r.path),paths);
		for(const pass of ["first","second"])
		{
			const identity=base.originals[pkg][pass].report; seen.add(identity);
			const report=original[identity]; assert.equal(sha256(canonicalJson(report)),identity);
			assert.equal(report.schemaVersion,1); assert.deepEqual(report.runs.map(r=>r.path),paths);
			for(const [i,o] of report.runs.entries())
			{
				const c=checked[i], t=typed[i];
				for(const f of ["offlineInstall","compilerFreePath","sourceRelocatedBeforeInstallation"]) assert.equal(o[f],true);
				assert.deepEqual(o.typescript,{strict: true,executed: true}); validateComponentPackageReceipt(o.receipt);
				assert.equal(o.receipt.package.package,pkg+"@1.0.0");
				assert.deepEqual([sha256(canonicalJson(o.receipt)),o.receipt.package.sha256,o.receipt.runtime.sha256],[c.receipt,c.component,c.runtime]);
				assert.deepEqual([t.receiptSha256,t.component,t.runtime],[c.receipt,c.component,c.runtime]);
				assert.deepEqual([o.sourceSha256,o.consumerSha256,o.result],[c.sourceSha256,c.consumerSha256,c.result]);
				checkFieldOutcome(pkg,o.result);
				assert.deepEqual(o.browsers.map(b=>b.engine),["chromium","firefox","webkit"]);
				for(const b of o.browsers)
				{
					assert.ok(b.version); assert.deepEqual(b.result,{page: o.result,worker: o.result,react: o.result});
				}
				for(const k of ["sourceSha256","helper","declarationsSha256","emittedSha256","emittedHelper","compilerSha256","ir"]) assert.match(t[k],digest);
				checkFieldCalls(pkg,t.result);
				assert.deepEqual(t.fields.map(f=>[f.shape,f.field,f.method]),t.result.map(f=>[f.shape,f.field,f.method]));
				if(pass==="second") for(const {shape} of t.fields) for(const host of hosts)
				{
					const id=[host,shape,t.path,"field"].join("/");
					assert.ok(!exact.has(id)); exact.set(id,{evidence: "npm-installed-"+pkg+"-fields",voComment});
				}
			}
		}
	}
	assert.deepEqual([...seen].sort(),Object.keys(original).sort());
}
