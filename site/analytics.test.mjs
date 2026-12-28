/** @file The Tag Manager loader runs only on the published origin. */
import assert from "node:assert/strict";
import test from "node:test";
import { analyticsScript, tagManagerContainer } from "./analytics.mjs";
import { siteOrigin } from "./deployment.mjs";

/**
 * Run the inline head script against a stand-in page at one origin.
 *
 * @param {string} origin - Origin the page is served from.
 */
const run = origin => {
	const appended = [];
	const page = {
		location: { origin }
		, document: { createElement: tag => ({ tag }), head: { append: element => appended.push(element) } }
	};
	new Function("globalThis", analyticsScript)(page);
	return { appended, dataLayer: page.dataLayer };
};

test("the published origin loads its Tag Manager container once", () => {
	const { appended, dataLayer } = run(siteOrigin);
	assert.equal(appended.length, 1);
	assert.equal(appended[0].tag, "script");
	assert.equal(appended[0].async, true);
	assert.equal(appended[0].src, "https://www.googletagmanager.com/gtm.js?id=" + tagManagerContainer);
	assert.equal(dataLayer.length, 1);
	assert.equal(dataLayer[0].event, "gtm.js");
});

test("previews and test servers on other origins never contact Google", () => {
	for(const origin of ["http://127.0.0.1:4173", "http://localhost:5173", siteOrigin + ".example"])
	{
		const { appended, dataLayer } = run(origin);
		assert.deepEqual(appended, [], origin);
		assert.equal(dataLayer, undefined, origin);
	}
});
