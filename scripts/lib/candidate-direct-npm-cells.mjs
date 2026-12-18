/** @file Scope the first direct npm corpus to its exercised positions and original inventory witnesses. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { validateComponentPackageReceipt } from "../../src/release/component-package-receipt.mjs";

const primitives = ["unit","bool","uint8","uint16","uint32","uint64","int8","int16","int32","int64","nat","int","float32","float64","string","bytes","char","usize","isize"];
const fields = ["unit","flag","u8","u16","u32","u64","i8","i16","i32","i64","natural","integer","f32","f64","text","bytes","char","usize","isize"];
const structured = ["array","list","option","result","tuple","record","alias","variant","recursive"];
const paths = ["ordinary-source","reviewed-ir"], digest = /^[a-f0-9]{64}$/u;
const profiles = ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"];

/**
 * Add scoped rows only after matching the independently verified archive receipt, original
 * host reports, and separately compiled strict TS boundary callers. Historical packaging
 * and installed evidence are also intersected in candidateGapRows; counts alone never join.
 *
 * @param slices - Verified candidate slices by consumer profile.
 * @param ledger - Approved candidate and independent receipt digests.
 * @param read - Load the original accepted evidence bytes.
 */
export function addDirectNpmSlices(slices,ledger,read)
{
	const pin = ledger.npmDirectCorpus;
	const checked = (name,scope)=>{
		const bytes = read(name); assert.equal(sha256(bytes),pin[name],"Wrong "+name+" receipt");
		const r = JSON.parse(bytes); assert.equal(r.candidate,ledger.candidate);
		assert.equal(r.scope,scope); assert.equal(r.schemaVersion,1); return r;
	};
	const base = checked("npm-direct-corpus","npm-primitive-collection-first-batch");
	const records = checked("npm-strict-records","installed-strict-typescript-records");
	const callbacks = checked("npm-strict-callbacks","installed-strict-typescript-callbacks");
	assert.deepEqual(base.failures,[]); assert.equal(base.hosted.workflow,".github/workflows/candidate-npm-corpus.yml");
	assert.equal(base.hosted.artifact.name,"candidate-npm-corpus-"+ledger.candidate+"-"+base.verifier);
	assert.equal(base.hosted.artifact.apiDigest,"sha256:"+base.hosted.artifact.sha256);
	for(const r of [records,callbacks])
	{
		assert.equal(r.verifier,base.verifier); assert.deepEqual(r.hosted,base.hosted);
	}
	const fixtures = ["callables","records","structured-callables"];
	assert.deepEqual(Object.keys(base.results).sort(),fixtures);
	for(const fixture of fixtures)
	{
		const raw = read("npm-report-"+fixture), original = JSON.parse(raw);
		const accepted = base.results[fixture], typed = fixture==="records" ? records.routes : callbacks.results[fixture];
		const evidence = "npm-"+fixture+"-installed";
		assert.equal(original.schemaVersion,1);
		for(const rows of [original.runs,accepted,typed]) assert.deepEqual(rows.map(r=>r.path),paths);
		for(const pass of ["first","second"])
		{
			assert.equal(sha256(raw),base.originals[fixture][pass].report);
			assert.match(base.originals[fixture][pass].tap,digest);
		}
		for(const [i,path] of paths.entries())
		{
			const a = accepted[i], t = typed[i], o = original.runs[i], receipt = o.receipt;
			validateComponentPackageReceipt(receipt);
			assert.equal(receipt.package.package,(fixture==="structured-callables" ? "structured" : fixture)+"@1.0.0");
			assert.equal(sha256(canonicalJson(receipt)),a.receipt);
			assert.deepEqual([a.component,a.runtime],[receipt.package.sha256,receipt.runtime.sha256]);
			assert.deepEqual([t.component,t.runtime,t.receiptSha256],[a.component,a.runtime,a.receipt]);
			assert.equal(a.sourceSha256,o.sourceSha256); assert.equal(a.consumerSha256,o.consumerSha256);
			assert.deepEqual(o.result,a.result); assert.deepEqual(o.typescript,{strict: true,executed: true});
			for(const k of ["offlineInstall","compilerFreePath","sourceRelocatedBeforeInstallation"]) assert.equal(o[k],true);
			assert.deepEqual(o.browsers.map(b=>b.engine),["chromium","firefox","webkit"]);
			for(const b of o.browsers)
			{
				assert.ok(b.version); assert.deepEqual(b.result,{page: a.result,react: a.result,worker: a.result});
			}
			for(const k of ["sourceSha256","declarationsSha256","emittedSha256","compilerSha256"]) assert.match(t[k],digest);
			assert.ok(t.node && t.tsc); assert.equal(o.node,t.node);
			if(fixture==="records")
			{
				assert.deepEqual(t.result,{fields,rejectedFields: fields,emptyArray: true,nestedArrays: true,independentCopies: true});
				assert.ok(a.result.checks>3000 && a.result.primitives===19 && a.result.records===7);
			}
			else
			{
				assert.match(t.helper,digest); assert.match(t.emittedHelper,digest);
				assert.deepEqual(t.result.map(r=>r.name),fixture==="callables" ? primitives : structured);
				for(const r of t.result) assert.ok(r.valid>=(r.name==="unit" ? 1 : 2) && r.invalidInput===true && r.invalidReply===true);
				if(fixture==="callables") assert.ok(a.result.primitives===19 && a.result.wordBits===32 && a.result.checks>8000);
				else assert.ok(a.result.shapes===9 && a.result.checks>100000 && a.result.rejections>40);
			}
			const add = (shapes,positions)=>{
				for(const host of profiles) for(const shape of shapes) for(const position of positions)
					slices.get(host).push({shape,position,path,evidence,voComment: pin.voComment});
			};
			if(fixture==="records")
			{
				add(primitives,["field"]); add(["array","record"],["parameter","result","field"]);
			}
			else
			{
				add(fixture==="callables" ? primitives : structured,["callback-parameter","callback-result"]);
				// Char, USize and ISize direct parameters/results have different inventory witnesses.
				if(fixture==="callables") add(primitives.slice(0,16),["parameter","result"]);
			}
		}
	}
	return slices;
}
