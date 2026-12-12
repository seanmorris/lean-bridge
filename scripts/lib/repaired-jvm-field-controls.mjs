/** @file Bind each offline field-package restore to its distinct original JAR and POM. */
import assert from "node:assert/strict";
import {sha256} from "../../src/capsule/node.mjs";
import {jvmFieldSuites} from "./candidate-jvm-corpus.mjs";
import {jvmFieldsDigest,successorJvmFieldKeys} from "./successor-jvm-fields.mjs";
import {checkRepairedMavenResolution} from "./repaired-jvm-resolution.mjs";
/**
 * Require all six component-only resolutions, including both authoring routes.
 *
 * @param parent - Original qualified historical record, not a repaired release.
 * @param suiteControls - Independent stock Maven results by suite.
 */
export function jvmFieldControlSet(parent,suiteControls)
{
	assert.equal(sha256(parent),jvmFieldsDigest);const earlier=JSON.parse(parent);successorJvmFieldKeys(earlier);
	const suites=Object.keys(jvmFieldSuites).sort();assert.deepEqual(Object.keys(suiteControls).sort(),suites);
	for(const suite of suites)
	{
		const c=suiteControls[suite],original=earlier.suites[suite],collections=suite==="collections";
		assert.deepEqual([c.suite,c.parent,c.scope,c.upload],[suite,jvmFieldsDigest,"historical-jvm-field-named-restores",earlier.hosted.uploads[collections?suite:suite+"-first"].id]);
		const routes=["ordinary-source","reviewed-ir"];assert.deepEqual(Object.keys(c.restores).sort(),routes);
		for(const route of routes)
		{
			const row=collections?original.routes.find(r=>r.path===route):original.routes[route];
			checkRepairedMavenResolution(suite,c.restores[route],row.archive,row.pom);
		}
	}
	return {scope: "six-historical-jvm-field-package-restores",suites: suiteControls};
}
