/** @file Join the public nullable carrier to the contents of the wheel, gem and authenticated CPAN package pair. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {hashBindingIr} from "../../src/binding-ir/canonical.mjs";
import {checkNominalPrimitiveSubtypeRubyArchive as openGem} from "../../tests/helpers/nominal-primitive-subtype-ruby-archive.mjs";
import {installedNullPositions} from "./candidate-npm-contracts.mjs";
import {inspectCorpusWheel} from "./candidate-python-corpus.mjs";
import {scriptingPositions} from "./candidate-scripting-null-author.mjs";

/**
 * Authenticate every language-package member, then extract the public file that each moved interpreter loaded.
 *
 * @param dir - Exact handoff.
 * @param pkg - Verified package-set entry.
 * @param expected - Reconstructed author, model and runtime digests.
 */
export async function scriptingNullLanguageArchive(dir,pkg,expected)
{
	const python=pkg.target==="pypi",host=python?"python":"ruby",target=python?"pypi":"rubygems",name="host-null-demo-api",module="lean_host_null_demo";
	const tag=python?"host_null_demo_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl":"host-null-demo-api-1.0.0-x86_64-linux.gem";
	assert.deepEqual([pkg.target,pkg.ecosystem,pkg.name,pkg.version,pkg.profile,pkg.role,pkg.runtimeDelivery,pkg.requires,pkg.artifacts.length],[target,target,name,"1.0.0","native-library-v1","component","embedded",[],1]);
	const [file]=pkg.artifacts;assert.equal(file.path,"archives/"+tag);const path=join(dir,file.path),archive=await readFile(path);assert.deepEqual([archive.length,sha256(archive)],[file.bytes,file.sha256]);
	const base=python?module+"/lean_bridge/":"lean-bridge/",innerPath=base+"package-receipt.json";
	let members,inner,embedded;
	if(python)
	{
		({members,inner,embedded}=await inspectCorpusWheel(archive,name,module));
		const meta=members.get("host_null_demo_api-1.0.0.dist-info/METADATA").toString().split("\n\n",1)[0];
		assert.match(meta,/^Requires-Python: >=3\.11$/mu);assert.doesNotMatch(meta,/^Requires-Dist:/mu);
	}
	else
	{
		const tgz=execFileSync("tar",["-xOf",path,"data.tar.gz"],{maxBuffer: 96<<20});
		const raw=execFileSync("tar",["-xzOf","-",innerPath],{input: tgz,maxBuffer: 8<<20});embedded=JSON.parse(raw);inner=sha256(raw);
		assert.equal(raw.toString(),canonicalJson(embedded));const files={...embedded.files,[innerPath]: {bytes: raw.length,sha256: inner}};
		members=openGem({archive,artifact: file,files,receiptBytes: raw});
	}
	const raw=members.get(base+"component/model.json"),model=JSON.parse(raw),ir=JSON.parse(members.get(base+"component/binding-ir.json"));
	assert.deepEqual(model.bindingIr,ir);assert.deepEqual(installedNullPositions(ir),scriptingPositions);
	assert.deepEqual([sha256(raw),hashBindingIr(ir),model.sourceIdentity.sourceTreeSha256],[expected.model,expected.binding,expected.tree]);
	assert.deepEqual(embedded.sourceIdentity,model.sourceIdentity);assert.equal(embedded.bindingIrSha256,expected.binding);
	assert.deepEqual([embedded.runtimeIdentity,sha256(members.get(base+"runtime.json")),pkg.runtimeIdentity],[expected.runtime,expected.runtime,expected.runtime]);
	const sources=Object.fromEntries([...members].filter(([p])=>python?p.startsWith(module+"/") && p.endsWith(".py"):p.startsWith("lib/") && p.endsWith(".rb")).map(([p,b])=>[p,sha256(b)]));
	assert.ok(Object.keys(sources).length>0);return {host,archive: file.sha256,inner,files: sha256(canonicalJson(embedded.files)),fileSet: sha256(canonicalJson([...Object.keys(embedded.files),innerPath].sort())),sources};
}
