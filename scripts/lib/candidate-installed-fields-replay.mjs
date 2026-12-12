/** @file Independently inspect the exact packages, immutable public programs and both installed record reports. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readClosedPackageZip } from "../../tests/helpers/closed-package-zip.mjs";
import { readOwnedPerlCallbackVariantTar as untar } from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";
import { checkNominalPrimitiveSubtypeRubyArchive as gemFiles } from "../../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs";
import { primitiveFields } from "../../tests/helpers/record-fixture.mjs";
import { pythonTypingWheels } from "../../tests/helpers/python-wheel-install.mjs";
import { checkInstalledCollections,collectionHosts } from "./candidate-installed-collections.mjs";
import { inspectCorpusWheel } from "./candidate-python-corpus.mjs";
import { checkRustVendor } from "./candidate-rust-corpus.mjs";
import { corpusCandidate,successorNpmProduct } from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const srcNames={python: "python.py",ruby: "ruby.rb",dotnet: "dotnet.cs",rust: "rust.rs"};
const facade={python: "lean_collections/__init__.pyi",ruby: "lib/lean_bridge/collections.rb",dotnet: "lean-bridge/dotnet/src/LeanBridge.Collections/Api.cs",rust: "src/lib.rs"};
/**
 * Compare the relocated interpreter's installed dependency with the two offline wheel pins.
 *
 * @param o - One original installed caller record.
 * @param i - Its ordered 3.11 minimum/current or 3.12 standard selection.
 */
export function checkInstalledPythonFeed(o,i)
{
	assert.equal(o.resolvedOffline,true);assert.equal(o.installedDependencyUnchanged,true);
	assert.deepEqual(o.requires,['typing_extensions (<5,>=4.6); python_version < "3.12"']);
	if(i===2)
	{assert.deepEqual([o.dependency,o.installedDependency],[null,null]);return;}
	assert.ok(i===0 || i===1);const version=i===0 ? "4.6.0" : "4.16.0",wheel=o.dependency;
	assert.deepEqual([wheel.name,wheel.version,wheel.archive,wheel.sha256,o.installedDependency.version],["typing_extensions",version,"typing_extensions-"+version+"-py3-none-any.whl",pythonTypingWheels[version],version]);
	assert.ok(wheel.bytes>0);const files=o.installedDependency.files;
	for(const p of ["typing_extensions.py","typing_extensions-"+version+".dist-info/METADATA"])
	{assert.ok(files[p].bytes>0);assert.match(files[p].sha256,/^[a-f0-9]{64}$/u);}
}
/**
 * Do not infer fields just because an array or a record exists. Check the
 * program that inspects the scalar record, changes its fields, and shuffles a nested record.
 *
 * @param host - Exact downstream profile.
 * @param code - Immutable public caller bytes.
 */
export function installedFieldWitness(host,code)
{
	const t=code.toString(),requireTerm=s=>assert.ok(t.includes(s),host+": "+s);
	if(host==="python") for(const s of ["record = api.Primitives(*interpreted)","check(call(\"record_inspect\", record))","for index in range(1, len(interpreted)):","check(not call(\"record_inspect\", api.Primitives(*changed)))","result = call(\"record_shuffle\", packet)","same(result, expected)"]) requireTerm(s);
	else if(host==="ruby") for(const s of ["fields = FIELDS.fetch(API::Primitives)","check(call(:record_inspect, record))","(1...fields.length).each do |index|","check(!call(:record_inspect, API::Primitives.new(**fields.zip(changed).to_h)))","out = call(:record_shuffle, packet)","same(out, expected)"]) requireTerm(s);
	else
	{
		assert.ok(host==="rust" || host==="dotnet");const rust=host==="rust";
		for(const field of Object.keys(primitiveFields).slice(1)) requireTerm(rust ? "changed!("+(field==="char" ? "char_" : field)+"," : "record with { "+field[0].toUpperCase()+field.slice(1)+" =");
		for(const s of rust ? ["&[value.unit]","check(!call!(api::record_inspect(&value)))","call!(api::record_shuffle(&input))","output.compare(&expected)"] : ["new[] { value.Unit }","Check(!Call(() => Api.RecordInspect(changed)))","Api.RecordShuffle(input)","Same(output, expected)"]) requireTerm(s);
	}
	assert.equal(sha256(code),collectionHosts[host][3]);return sha256(code);
}
/**
 * Verify the complete shipped file set, not a matching sidecar with different package bytes.
 *
 * @param host - Runtime profile.
 * @param archive - Verified original archive descriptor.
 * @param dir - Retained first-pass route directory.
 */
async function payload(host,archive,dir)
{
	const file=join(dir,"handoff",archive.path),bytes=await readFile(file),innerPath=(host==="python" ? "lean_collections/lean_bridge/" : "lean-bridge/")+"package-receipt.json";let files;
	assert.deepEqual([bytes.length,sha256(bytes)],[archive.bytes,archive.sha256]);
	if(host==="python") files=(await inspectCorpusWheel(bytes,"collections-api","lean_collections")).members;
	else if(host==="dotnet") files=readClosedPackageZip(bytes);
	else if(host==="rust") files=untar(bytes,"collections-api-1.0.0");
	else
	{
		const data=execFileSync("tar",["-xOf",file,"data.tar.gz"],{maxBuffer: 96<<20}),inner=execFileSync("tar",["-xzOf","-",innerPath],{input: data,maxBuffer: 2<<20});
		files=gemFiles({archive: bytes,artifact: archive,files: {...JSON.parse(inner).files,[innerPath]: {bytes: inner.length,sha256: sha256(inner)}},receiptBytes: inner});
	}
	const inner=files.get(innerPath),m=JSON.parse(inner);assert.equal(inner.toString(),canonicalJson(m));
	const [ecosystem,name]=collectionHosts[host];assert.deepEqual([m.kind,m.name,m.version],["lean-bridge-ordinary-"+(host==="python" ? "python" : ecosystem)+"-package",name,"1.0.0"]);
	if(host==="dotnet" || host==="rust")
	{
		assert.deepEqual([...files.keys()].sort(),[...Object.keys(m.files),innerPath].sort());
		for(const [p,f] of Object.entries(m.files))
		{const b=files.get(p);assert.deepEqual([b.length,sha256(b)],[f.bytes,f.sha256],p);}
	}
	return {files,m,inner: sha256(inner)};
}
/**
 * Compare complete first/second evidence and reconcile installed manifests to actual originals.
 *
 * @param root - Extracted authenticated original upload.
 * @param host - Runtime selection.
 * @param events - Lines from the selected, finished producer job.
 * @param verifier - Full producer commit.
 * @param original - Reader bound to the immutable candidate revision.
 * @param [product] - Frozen default or the exact successor, selected by the authenticated workflow.
 */
export async function replayInstalledFields(root,host,events,verifier,original,product=corpusCandidate)
{
	assert.ok([corpusCandidate,successorNpmProduct,workshopPackageProduct].includes(product));
	const suite=host+"-collections",file=(...p)=>readFile(join(root,...p)),first=join(root,"first"),second=join(root,"second");
	const rows=await checkInstalledCollections(first,suite);assert.deepEqual(await checkInstalledCollections(second,suite,first),rows);
	const test=sha256(original("tests/"+suite+".test.mjs")),caller=installedFieldWitness(host,original("tests/fixtures/collection-consumers/"+srcNames[host]));
	const raw=await file("comparison.json");assert.equal(raw.toString(),canonicalJson({candidate: product,verifier,suite,test,rows}));
	assert.deepEqual(events.filter(l=>l.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	const reports=[],originals={};
	for(const pass of ["first","second"])
	{
		const b=await file(pass,"report.json");reports.push(JSON.parse(b).reports);originals[pass]={report: sha256(b),tap: sha256(await file(pass,"run.tap"))};
	}
	const routes=[];for(const [i,row] of rows.entries())
	{
		const p=row.path,dir=join(first,p),{files,m,inner}=await payload(host,row.archive,dir);
		assert.deepEqual([m.bindingIrSha256,m.runtimeIdentity],[row.binding,row.runtime]);
		const prefix=host==="python" ? "lean_collections/lean_bridge/component/" : "lean-bridge/component/";
		const model=files.get(prefix+"model.json");assert.deepEqual(model,await file("first",p,"model.json"));assert.equal(sha256(model),row.model);
		assert.deepEqual(JSON.parse(files.get(prefix+"binding-ir.json")),JSON.parse(model).bindingIr);
		const api=files.get(facade[host]);assert.ok(api?.length);assert.equal(sha256(api),m.files[facade[host]].sha256);
		for(const [j,pass] of ["first","second"].entries())
		{
			const r=reports[j][i],cfg=JSON.parse(await file(pass,p,"lean-bridge.exports.json"));assert.equal(cfg.targets[collectionHosts[host][0]].name,m.name);
			const review=JSON.parse(model).sourceIdentity.reviewedBindingIr;
			if(review)
			{assert.equal(review.path,"reviewed.binding-ir.json");assert.equal(sha256(await file(pass,p,review.path)),review.sourceSha256);}
			else for(const d of ["Collections.recordInspect","Collections.recordShuffle"]) assert.ok(cfg.exports.includes(d),d);
			for(const [floor,o] of (host==="python" ? r.installations : [r]).entries())
			{
				assert.equal(o.installedReceiptSha256,inner);assert.deepEqual(o.installedFiles,m.files);
				if(host==="python")
				{
					checkInstalledPythonFeed(o,floor);
					assert.equal(o.python,o.name==="3.12-standard" ? "3.12.16" : "3.11.18");
					assert.equal(new Set(o.public.loadedLibraries.map(l=>l.path)).size,4);
					for(const {path,bytes,sha256: digest} of o.public.loadedLibraries) assert.deepEqual(m.files[path],{bytes,sha256: digest});
				}
				else
				{
					assert.equal(Object.keys(o.nativeLibraries).length,4);
					for(const [path,value] of Object.entries(o.nativeLibraries)) assert.deepEqual(host==="ruby" ? m.files[path].sha256 : m.files[path],value);
				}
			}
			if(host==="rust")
			{
				const v=r.dependencies,lock=files.get("Cargo.lock");assert.equal(v.lockSha256,sha256(lock));
				checkRustVendor(lock,v,k=>execFileSync("tar",["-xzOf",join(root,pass,p,v.archive),"dependencies/"+k+"/.cargo-checksum.json"],{maxBuffer: 1<<20}));
			}
		}
		routes.push({...row,inner,facade: sha256(api),fileSet: sha256(canonicalJson(m.files))});
	}
	return {test,caller,comparison: sha256(raw),originals,routes};
}
