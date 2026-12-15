/** @file Reconcile weak and strict PHP executions with original offline Composer package bytes. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { readVerifiedPackageSetReceipt } from "../../src/release/package-set-receipt.mjs";
import { readClosedPackageZip } from "../../tests/helpers/closed-package-zip.mjs";
import { phpCallableConsumer,phpCallableRequest } from "../../tests/helpers/php-callable-fixture.mjs";
import { phpCompoundConsumer,phpCompoundRequest } from "../../tests/helpers/php-compound-fixture.mjs";
import { validateBrickMathInstall } from "../../tests/helpers/brick-math.mjs";
import { phpIsolationFlags } from "../../tests/helpers/type-corpus-php.mjs";
import { callablePrimitives } from "../../tests/helpers/callable-fixture.mjs";
import { corpusShapes } from "./candidate-callable-positions.mjs";
import { checkCorpusTap } from "./candidate-npm-corpus.mjs";
import { componentRecordFields,componentRecordSuites } from "./candidate-component-record-fields.mjs";
import {phpContainerFacts,phpContainerSuites} from "./candidate-php-container-fields.mjs";

export const phpSuites={
	"php-callables": ["CALLABLE","callables","installed native PHP callables preserve nineteen primitives on both source paths"]
	, "php-compounds": ["COMPOUND","compounds","installed native PHP compounds preserve copied values on both source paths"]
	, "php-structured-callables": ["STRUCTURED_CALLABLE","structured","installed native PHP structured callbacks preserve nested values, exceptions and source-free closures"]
};
const embeddedPath="lean-bridge/package-receipt.json",routes=["ordinary-source","reviewed-ir"];
const digest=s=>assert.match(s,/^[a-f0-9]{64}$/u);
const definition=s=>Object.hasOwn(phpContainerSuites,s)?[phpContainerSuites[s][2],phpContainerSuites[s][1],phpContainerSuites[s][3]]:s==="php-collections" ? ["COLLECTION","collections",componentRecordSuites[s][3]] : phpSuites[s];

/**
 * Compare the two lexical modes and the actual deployed files, not just the test exit code.
 * Do not compare random scratch paths between independent builds.
 *
 * @param suite - Exact native PHP test.
 * @param row - Original candidate report for one route.
 * @param inner - Receipt parsed from the original Composer ZIP.
 * @param source - Unmodified structured caller (the other two have their own factories).
 * @param collection - Candidate collection caller, request and documentation factories when selected.
 * @param ir - Public binding declarations for this corpus suite.
 */
export function phpCorpusFacts(suite,row,inner,source="",collection,ir)
{
	const [,slug]=definition(suite),structured=slug==="structured",compound=slug==="compounds",record=slug==="collections",copied=compound || record;
	const {path}=row,pkg=row.packages[0],i=structured ? row.installation : row,e=i.php;
	assert.ok(routes.includes(path)); assert.equal(row.profile,"php-native"); assert.equal(row.sourceRemovedBeforeInstallation,true);
	assert.deepEqual([inner.name,inner.version,inner.ecosystem,inner.kind,inner.glibcMinimumVersion],["lean-bridge-"+slug+"/api","1.0.0","composer","lean-bridge-ordinary-php-package","2.38"]);
	assert.deepEqual([inner.bindingIrSha256,inner.runtimeIdentity,inner.sourceIdentity.sourceTreeSha256],[row.bindingIrSha256,pkg.runtimeIdentity,row.sourceTreeSha256]);
	assert.deepEqual(e.packageReceipt,inner); assert.equal(e.packageReceiptSha256,sha256(canonicalJson(inner)));
	assert.equal(e.archiveSha256,pkg.artifacts[0].sha256); assert.equal(e.bindingIrSha256,row.bindingIrSha256);
	for(const flag of phpIsolationFlags) assert.equal(e[flag],true,flag);
	assert.match(e.version,/^8\.(?:[2-9]|\d{2,})\.\d+/u); assert.match(e.composerVersion,/^Composer version 2\.\d+\.\d+/u);
	digest(e.hostSha256); digest(e.composerSha256); validateBrickMathInstall(e,e.deployment);
	const prefix="vendor/"+inner.name+"/";
	assert.deepEqual(Object.keys(e.deployment).filter(p=>p.startsWith(prefix)).map(p=>p.slice(prefix.length)).sort(),[embeddedPath,...Object.keys(inner.files)].sort());
	for(const [f,id] of Object.entries(inner.files)) assert.deepEqual(e.deployment[prefix+f],id);
	assert.equal(e.deployment[prefix+embeddedPath].sha256,e.packageReceiptSha256);
	if(Object.hasOwn(phpContainerSuites,suite))return phpContainerFacts(suite,row,inner,ir);
	const request=structured ? canonicalJson({schemaVersion: 1,sourcePath: path,shapes: corpusShapes}) : (record ? collection.phpCollectionRequest : compound ? phpCompoundRequest : phpCallableRequest)(path);
	assert.equal(e.requestSha256,sha256(request)); assert.equal(e.deployment["request.json"].sha256,e.requestSha256);
	assert.deepEqual(e.executions.map(x=>x.mode),["weak","strict"]); assert.deepEqual(i.observation,e.executions[0].observation);
	if(structured)
	{
		assert.equal(row.consumerSourceSha256,sha256(source));
		for(const key of ["publicCallsUninstrumented","relocatedBeforeInstallation"]) assert.equal(row[key],true);
		assert.equal(row.publisherDocumentation.compiled,true); digest(row.publisherDocumentation.sourceSha256);
		assert.deepEqual(row.faults.shapes.map(x=>x.shape),corpusShapes); assert.ok(row.faults.faults>0);
		assert.equal(row.faults.documentation.executions,2); assert.equal(row.faults.documentation.installedPublicApi,true);
	}
	if(copied || structured)
	{
		assert.equal(row.handoffRemovedBeforeExecution,true);
		for(const k of ["inMemoryProbeOnly","separateProcess","compilerFree","unchangedDeployment","publicConsumersRepeatedAfterProbe"]) assert.equal(row.faults[k],true);
		if(copied) assert.ok(row.faults.failures>0 && row.faults.malformedOutputCases>0);
		if(record)
		{assert.ok(row.faults.partialInputCases>0);assert.deepEqual(row.documentation,collection.phpCollectionDocumentation());}
	}
	const counts={}; for(const {mode,observation: o} of e.executions)
	{
		const caller=structured ? source.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict" ? 1 : 0)+");")
			.replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(path==="reviewed-ir" ? "value" : "arg")+"';") : (record ? collection.phpCollectionConsumer : compound ? phpCompoundConsumer : phpCallableConsumer)(mode,path);
		assert.equal(e.consumerSources[mode],sha256(caller)); assert.equal(e.deployment[mode+".php"].sha256,e.consumerSources[mode]);
		assert.equal(copied ? o.php : o.hostVersion,e.version); assert.ok(Number.isSafeInteger(o.checks) && o.checks>(compound ? 30000 : 50000));
		if(structured)
		{
			assert.ok(o.calls>2500 && o.rejected>600); assert.deepEqual(o.shapes,corpusShapes);
		}
		else if(copied)
		{
			assert.equal(o.word_bits,64); assert.deepEqual(o.primitives.map(p=>p.name),callablePrimitives.map(([,s])=>s));
			assert.ok(o.primitives.every(p=>p.checks>2000)); assert.ok(o.api.endsWith("/php-native/relocated/"+prefix+"src/Api.php"));
			if(record)
			{assert.ok(o.calls>4000 && o.checks>100000 && o.rejections>50);assert.equal(o.records,7);assert.equal(o.documentation,row.documentation.stdout);}
		}
		else assert.equal(o.fork,true);
		const libs=Object.entries(copied ? o.native_libraries : o.libraries),actual=[];
		for(const [location,hash] of libs)
		{
			const parts=location.split("/php-native/relocated/"+prefix); if(!copied) assert.equal(parts.length,2);
			const rel=copied ? location : parts[1]; assert.match(rel,/^native\/linux-x64\/lib\w+\.so$/u);
			assert.equal(inner.files[rel].sha256,hash); actual.push(rel);
		}
		assert.equal(actual.length,4); assert.deepEqual(actual.sort(),Object.keys(inner.files).filter(f=>/^native\/linux-x64\/lib\w+\.so$/u.test(f)).sort());
		counts[mode]=o.checks;
	}
	assert.notEqual(e.consumerSources.weak,e.consumerSources.strict);
	return {
		counts
		, sources: e.consumerSources
		, request: e.requestSha256
		, php: e.version
		, host: e.hostSha256
		, composer: e.composerVersion
		, tool: e.composerSha256
		, inner: e.packageReceiptSha256
		, ...row.faults ? {faults: sha256(canonicalJson(row.faults))} : {}
	};
}

/**
 * Verify the two full handoffs, their Binding IR and authoring inputs, and every file inside the original archive.
 *
 * @param folder - One fresh test invocation.
 * @param suite - Native PHP test.
 * @param shared - First-pass root, only for a byte-identical deduplicated archive.
 */
export async function checkPhpBuild(folder,suite,shared)
{
	const [,slug,title]=definition(suite),name="lean-bridge-"+slug+"/api",collection=slug==="collections" ? await import("../../tests/helpers/php-collection-fixture.mjs") : null;
	checkCorpusTap(await readFile(join(folder,"run.tap"),"utf8"),title);
	const report=JSON.parse(await readFile(join(folder,"report.json"))); assert.deepEqual(report.reports.map(r=>r.path),routes);
	const src=slug==="structured" ? await readFile(new URL("../../tests/fixtures/structured-callable-consumers/php.php",import.meta.url),"utf8") : "";
	const rows=[]; for(const row of report.reports)
	{
		const path=row.path,dir=join(folder,path),handoff=join(dir,"handoff"),artifactRoot=join(shared??folder,path,"handoff");
		const {receipt,result}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json"),artifactRoot});
		assert.equal(result.archives,1); assert.equal(receipt.packages.length,1); assert.deepEqual(receipt.packages,row.packages);
		const [p]=receipt.packages,[archive]=p.artifacts; assert.deepEqual([p.target,p.role,p.ecosystem,p.name,p.version,p.runtimeDelivery,p.requires],["php-native","component","composer",name,"1.0.0","embedded",[]]);
		assert.equal(archive.path,"archives/lean-bridge-"+slug+"-api-1.0.0-linux-x86_64.zip");
		const files=readClosedPackageZip(await readFile(join(artifactRoot,archive.path))),innerBytes=files.get(embeddedPath),inner=JSON.parse(innerBytes);
		assert.equal(canonicalJson(inner),innerBytes.toString());
		assert.deepEqual([...files.keys()].sort(),[embeddedPath,...Object.keys(inner.files)].sort());
		for(const [f,identity] of Object.entries(inner.files))
		{
			const b=files.get(f); assert.deepEqual(identity,{bytes: b.length,sha256: sha256(b)});
		}
		const bytes=await readFile(join(dir,"model.json")),model=JSON.parse(bytes),ir=model.bindingIr;
		assert.deepEqual(files.get("lean-bridge/component/model.json"),bytes); assert.deepEqual(JSON.parse(files.get("lean-bridge/component/binding-ir.json")),ir);
		assert.equal(hashBindingIr(ir),row.bindingIrSha256); assert.equal(row.bindingIrSha256,model.bindingIrSha256);
		assert.equal(sha256(files.get("lean-bridge/runtime.json")),p.runtimeIdentity);
		assert.equal(sha256(bytes),row.modelSha256); assert.equal(result.receiptSha256,row.receiptSha256); assert.equal(receipt.source.treeSha256,row.sourceTreeSha256);
		assert.deepEqual(model.sourceIdentity,inner.sourceIdentity);
		const cfg=JSON.parse(await readFile(join(dir,"lean-bridge.exports.json"))),review=model.sourceIdentity.reviewedBindingIr;
		assert.deepEqual(cfg.targets["php-native"],{name,version: "1.0.0"}); assert.equal(Boolean(review),path==="reviewed-ir");
		if(review)
		{
			assert.match(review.path,/^[a-z-]+\.binding-ir\.json$/u); assert.equal(review.sourceSha256,sha256(await readFile(join(dir,review.path))));
		}
		else assert.ok(cfg.exports.length);
		const facts=phpCorpusFacts(suite,row,inner,src,collection,ir);
		if(collection)
		{
			facts.fields=componentRecordFields(suite,ir,collection.phpCollectionConsumer("weak",path));
			assert.deepEqual(componentRecordFields(suite,ir,collection.phpCollectionConsumer("strict",path)),facts.fields);
		}
		rows.push({path,archive,receipt: result.receiptSha256,model: row.modelSha256,bindingIr: row.bindingIrSha256,runtime: p.runtimeIdentity,sourceTree: row.sourceTreeSha256,facts});
	}
	return rows;
}
