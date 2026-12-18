/** @file Source instrumentation and field contracts do not themselves count as installed evidence. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {portableOwnerInstrument,portableOwnerBuildOptions,portableOwnerBuildPins} from "../scripts/lib/repaired-portable-owner-builds.mjs";
import {ownedCheckedRecordLanguageSelection as select} from "./helpers/owned-checked-record-language-fixture.mjs";
import {fieldRoutes,fieldHosts,portableOwnedFieldSites} from "../scripts/lib/candidate-portable-owned-fields.mjs";
test("the instrumentation changes only the original compiler import, never the consumer or field checks",()=>{
	const source=readFileSync(new URL("./owned-checked-record-language-packaging.test.mjs",import.meta.url),"utf8"),line='import { buildCanonicalProject } from "../src/build/canonical-build.mjs";',replacement='import { buildCanonicalProject } from "file:///synthetic-capture.mjs";';
	assert.equal(sha256(source),"c2ee73a21a173a41f3568128f268fce0f40d644d0f65c50b38d8b7359f68b7f6");const changed=portableOwnerInstrument(source,"file:///synthetic-capture.mjs");assert.equal(changed.replace(replacement,line),source);
	assert.throws(()=>portableOwnerInstrument(source.replace(line,""),"file:///synthetic-capture.mjs"));assert.throws(()=>portableOwnerInstrument(source+"\n"+line,"file:///synthetic-capture.mjs"));
});
test("the no-lock compiler mode is explicit and cannot be reported as a dependency snapshot build",()=>{
	const original={projectRoot: "/synthetic-source",outputRoot: "/synthetic-output",targets: ["pypi","rubygems","cargo"],environment: {LANG: "C"}},actual=portableOwnerBuildOptions(original);
	assert.deepEqual(actual,{...original,cache: {policy: "off",directory: null}});assert.equal(actual.environment,original.environment);assert.equal(actual.lakeSnapshot,undefined);
	assert.throws(()=>portableOwnerBuildOptions({...original,lakeSnapshot: {sha256: "0".repeat(64)}}));assert.throws(()=>portableOwnerBuildOptions({...original,targets: ["pypi"]}));
});
test("all four ordinary/reviewed and full/result-only author contracts match the authenticated originals",()=>{
	for(const route of fieldRoutes)
{const selected=select(route,fieldHosts),pin=portableOwnerBuildPins[route];assert.equal(sha256(canonicalJson(selected.configuration)),pin.config);assert.equal(sha256(canonicalJson(selected.reviewedIr)),pin.review);
		assert.equal(portableOwnedFieldSites(selected.reviewedIr,!selected.resultOnly)[0].field,"holder");assert.deepEqual(Object.keys(pin.archives).sort(),["cargo","pypi","rubygems"]);}
});
