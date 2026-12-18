/** @file Bind the public signatures to finite Lean applications, including an observable non-default instance. */
import assert from "node:assert/strict";
import {reviewedNativeSpecializationIr} from "../../tests/helpers/reviewed-native-specialization-fixture.mjs";
import {nativeSpecializations,nativeSpecializationSignatures} from "../../tests/helpers/native-specialization-install.mjs";
import {reviewedContractDifference} from "../../src/analyze/reviewed-source.mjs";
import {validateBindingIr} from "../../src/binding-ir/contract.mjs";

export const specializedPackage="specialized",specializationFixture="tests/fixtures/onboarding/native-specializations";
export const specializedNode={open: [],values: [4294967295,"λ",String(2n**200n)],selected: 37,explicit: "left",sum: String(2n**201n),refused: 4,recovery: 23};
export const specializationShapes=["generic","implicit","instance"];
/**
 * Derive the independent author inputs for each route.
 *
 * @param route - Public author source route.
 */
export function specializationSelection(route)
{
	assert.ok(["ordinary-source","reviewed-ir"].includes(route));const reviewed=route==="reviewed-ir",expected=reviewedNativeSpecializationIr();
	return {reviewed,expected,configuration: {schemaVersion: 1,modules: ["Specialized"],...reviewed?{}:{exports: Object.keys(nativeSpecializationSignatures),specializations: nativeSpecializations}}};
}
/**
 * A function whose name merely resembles a specialization is not evidence.
 * Require the concrete Lean applications, closed domains and the selected dictionary.
 *
 * @param ir - IR read from the shipped bundle.
 * @param declarations - Shipped public TypeScript.
 */
export function specializedContract(ir,declarations)
{
	const contract=specializedApplications(ir);
	for(const name of contract.closedExports)assert.match(declarations,new RegExp("export declare function "+name+"\\(","u"));
	for(const name of ["echo","choose","first","duplicate"]) assert.doesNotMatch(declarations,new RegExp("function "+name+"\\(","u"));
	return contract;
}

/**
 * Read the chosen Lean applications without assuming any particular consumer language.
 *
 * @param ir - Actual binding from the delivered component.
 */
export function specializedApplications(ir)
{
	validateBindingIr(ir);assert.equal(reviewedContractDifference(reviewedNativeSpecializationIr(),ir),null);
	const choices={};
	for(const d of ir.declarations)
	{
		assert.deepEqual(d.typeParameters,[]);assert.deepEqual(d.assurance,[]);
		const s=d.source.extensions?.["lean-lang.org/specialization"];
		if(s) choices[d.name]=s.application;
	}
	assert.equal(Object.keys(choices).length,10);
	for(const name of ["echo","choose","first","duplicate"])assert.ok(!ir.declarations.some(d=>d.name===name));
	assert.match(choices.chooseWord,/Specialized\.instInhabitedUInt32_specialized/u);
	return {shapes: [...specializationShapes],applications: choices,closedExports: ir.declarations.map(d=>d.name).sort()};
}

/**
 * Compare a real public page, React or dedicated worker with the candidate's original client.
 *
 * @param observed - Browser execution result.
 * @param profile - Expected public realm.
 * @param route - Author source route represented by the package.
 */
export function checkSpecializedBrowserResult(observed,profile,route)
{
	assert.ok(["browser-javascript","browser-react","browser-worker"].includes(profile));assert.match(observed.hostVersion,/^\d+\.\d+/u);
	assert.deepEqual(observed,{schemaVersion: 1,profile,module: specializedPackage,realm: profile==="browser-worker"?"dedicated-worker":"window",hostVersion: observed.hostVersion,results: {module: specializedPackage,route,checks: 2016,rejections: 5,instanceDefault: 37}});
}
