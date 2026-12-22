/**
 * Public semantic C values and callbacks routed through the owned WIT component.
 * Production package admission and installed receipts are recorded separately.
 *
 * @file
 */
import { generateOwnedCPackage } from "../c/owned-package.mjs";
import { generateOwnedCValues, ownedCProjectionRequiresValueCopies } from "../c/owned-values.mjs";
import { generateOwnedAggregateCarriers } from "../../build/owned-aggregate-carriers.mjs";
import { compileOwnedNativeValueLayout } from "../native/owned-value-layout.mjs";
import { compileOwnedWitGraphModel } from "./owned-graph-model.mjs";
import { renderOwnedWitSession } from "./owned-session.mjs";

/**
 * Reuse checked public value/callback conversions, but route every exported
 * operation and returned closure invocation through an actual WIT call. Retain
 * and copy helpers manipulate local result ownership without running an export.
 *
 * @param options - Authenticated compiler metadata and component identity.
 * @param componentBytes - Compiled binary of the generated WIT projection.
 * @param settings - Optional WIT package coordinates.
 */
export const generateOwnedWitPackage = (options, componentBytes, settings = {}) => {
	let model;
	// Callback-only values still need typed copies when host callbacks are absent.
	// An unused capability must not add helpers to predecessor packages.
	const callbackAnchors = options.callbackResultAnchors === true
		&& compileOwnedNativeValueLayout(generateOwnedAggregateCarriers(options).model.bindingIr, options)
			.callbacks.some(callback => callback.anchor !== undefined);
	const values = generateOwnedCValues(generateOwnedAggregateCarriers(options).model.bindingIr, options);
	const valueCopies = callbackAnchors || ownedCProjectionRequiresValueCopies(values);
	const generated = generateOwnedCPackage({ ...options, ...valueCopies ? { valueCopies: true } : {} }, {
		publicPrefix: ownedWitPublicPrefix
		, inputChecks: true
		, transferredInputs: options.transferredInputs === true
		, anchoredResults: options.anchoredResults === true
		, receiverExports: options.receiverExports === true
		, callbackResultAnchors: options.callbackResultAnchors === true
		, render: ({ generated }) => {
			model = compileOwnedWitGraphModel(generated.layout.model.bindingIr, settings, {
				transferredInputs: options.transferredInputs
				, anchoredResults: options.anchoredResults
				, receiverExports: options.receiverExports
				, callbackResultAnchors: options.callbackResultAnchors
			});
			if(generated.layout.header !== model.layout.header) throw new TypeError("Owned WIT and native value layouts must match");
			return renderOwnedWitSession(model, componentBytes, generated.inputChecks);
		}
	});
	return { ...generated, model };
};

/**
 * Resolve a separate host namespace without changing the authenticated IR.
 *
 * @param ir - Authenticated version-4 binding contract.
 * @param options - Explicit public C ownership capabilities.
 */
export const ownedWitPublicPrefix = (ir, options = {}) => `${generateOwnedCValues(ir, options).prefix}_wasmtime`;
