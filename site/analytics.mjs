/**
 * Load Google Tag Manager on the published site only. Local previews and
 * test servers run on other origins, so they never contact Google.
 *
 * @file
 */
import { siteOrigin } from "./deployment.mjs";

/** Tag Manager container for the published site. */
export const tagManagerContainer = "GTM-WQCBPXDV";

/**
 * Start the container the way Google's snippet does, after checking the origin.
 *
 * @param {string} origin - Published site origin.
 * @param {string} container - Tag Manager container ID.
 */
const loadTagManager = (origin, container) => {
	if(globalThis.location.origin !== origin) return;
	globalThis.dataLayer = globalThis.dataLayer || [];
	globalThis.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
	const script = globalThis.document.createElement("script");
	script.async = true;
	script.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(container);
	globalThis.document.head.append(script);
};

/** Inline script for every page head, beside the theme script. */
export const analyticsScript = `(${loadTagManager})(${JSON.stringify(siteOrigin)},${JSON.stringify(tagManagerContainer)});`;
