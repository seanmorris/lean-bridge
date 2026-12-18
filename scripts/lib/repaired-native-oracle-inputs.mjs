/** @file Identities of the two Lean libraries, their independent oracles and their unchanged public client sources. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
export const nativeOracleInputPins={
	"shop/ordinary-source": "b8e081b9e1a0d4b9e1233c7184e79b7683e750c47cebe262f33cc809f31101ce"
	, "shop/reviewed-ir": "75c1bf9a5db8421bb7e43dc45951ceed43bea2c1f064fdca8babaf9c3d0abe6d"
	, "telemetry/ordinary-source": "8daac2ad59d9c2ea3bcb369617657a00823dc9dcdcb939cfd9d8c16622ca4972"
	, "telemetry/reviewed-ir": "524bcf5a632811098c8b67e77b3b939484ba8bf2f64e13f89721eb0ac77308fc"
};
/**
 * Require the exact author, callers, oracle sources and cases, before any expensive compiler step.
 *
 * @param pair - Library and authoring route.
 * @param inputs - Identities measured in the candidate checkout.
 */
export function nativeOracleInputs(pair,inputs)
{
	assert.ok(Object.hasOwn(nativeOracleInputPins,pair));const h=sha256(canonicalJson(inputs));assert.equal(h,nativeOracleInputPins[pair]);return h;
}
