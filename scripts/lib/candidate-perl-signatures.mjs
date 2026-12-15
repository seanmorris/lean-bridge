/** @file Exact public Perl programs and checked observations on the four supported CPAN ABIs. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {composerSignatures,configureComposer,signatureAuthorInputs} from "./candidate-composer-signatures.mjs";
import {checkPerlEvidenceModule,perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";

const programs={
	defaults: ["optional-parameter-consumers/perl.pl","OptionalParameters","optional-parameter-perl:23\n",23]
	, dependent: ["dependent-fin-consumers/perl.pl","DependentFin","dependent-fin-ok:2037\n",2037]
	, specializations: ["specialization-consumers/perl.pl","Specialized","specialization-ok:2019\n",2019]
};
export const perlSignaturePins={
	defaults: {sources: "682afee9a73942fb11ccff817860f2017d34648a026fdab416e5a14e4e71f833",reviewSha: "354a10f1a218add83d620d1e747c79c9ddaa580d6ff988f58f87c1716d3bce48",trees: {"ordinary-source": "9ff7af31c4ecd4a7ee63bcf5db1455b8795d2b591862030293bf9fa00a698e7a","reviewed-ir": "ed626321afbc4feae093aec0efe21c1ed870643372abd18c416f1042faed30c5"}}
	, dependent: {sources: "e25c792dc13daaa4b3896252a83ea846c410a01d3eb24a0d40c217f16337a880",reviewSha: "f10fde74fd67949f090d6d05b4fd0d0e649d8f49912668f07cf76c0cdb7efba4",trees: {"ordinary-source": "ad6294a35aa33f9dbe5874c576ddb0695bcce178798798800795b66d3202b965","reviewed-ir": "dc8671439dae4f0fc2027fcdd5cfe73059672cfe102b6a0b60d3957b67d12d19"}}
	, specializations: {sources: "8b06f4be8abc68fc73d4f8fdf1521f1234775fb7ebf77d5e71968d34d8296ec9",reviewSha: "9eeaf66d36179833abfec6748f5bf666760af36d29a7fcbe3577e99ab956d97e",trees: {"ordinary-source": "1acbb185f77c0bc6165aa03d80fd6fd4889b93515452715854f379df67893ad2","reviewed-ir": "603a88caea1520f8de106033634c214edf459bab4ce2188da24874ee32ec50b7"}}
};
/**
 * Resolve the selected Perl signature suite.
 *
 * @param id - Identifier of the selected test suite.
 */
export function perlSignatureSpec(id)
{
	assert.ok(Object.hasOwn(programs,id));const [client,name,original,checks]=programs[id],module="LeanBridge::"+name;
	return {client,module,settings: {cpan: {module,version: "1.000"}},original,checks,boundary: composerSignatures[id].boundary};
}
export const repairedPerlSignatureHashes={defaults: "302754e40a245e1f49538265c6a37fa262820ef9c10963c49f0f6df0cf2c3bc4",dependent: "9f3458a188e31d1df8bb72a0dc9587e68170bc4a307cfdcbdc2c97caa8e42f22",specializations: "edb0159045dec940e9eac30541a39c72adb350e296e987bc7cf056a424f0e355"};
/**
 * Authenticate the source and application inputs of a Perl signature release.
 *
 * @param cwd - Working directory of the source checkout.
 * @param id - Identifier of the selected test suite.
 * @param product - Immutable product revision under test.
 */
export async function perlSignatureInputs(cwd,id,product=corpusCandidate)
{
	const {sources,load,review,ordinary,get,targets}=await signatureAuthorInputs(cwd,id,product),s=perlSignatureSpec(id);
	assert.deepEqual(targets.perl,["cpan",s.settings.cpan]);
	checkPerlEvidenceModule(s.module);checkPerlEvidenceModule(s.module,{archive: true});
	for(const p of ["tests/helpers/checked-record-perl-install.mjs","tests/helpers/perl-relocated-consumer.mjs","tests/helpers/copied-fixture-install.mjs","scripts/build-perl-toolchains.mjs","src/release/cpan-install.mjs","src/release/cpan-install-trace.mjs","src/release/cpan-package.mjs"])await get(p);
	const client=await get("tests/fixtures/"+s.client),file="candidate-perl-signatures/"+id+".pl",bounds=await readFile(new URL("../../tests/fixtures/"+file,import.meta.url));
	for(const b of [client,bounds])assert.ok(b.toString().includes("use "+s.module+";"));
	sources["verifier:"+file]=sha256(bounds);
	if(product===workshopPackageProduct)
	{
		const path="tests/helpers/copied-fixture-install.mjs",leaf="tests/helpers/pkg-config-arguments.mjs";
		assert.equal(sources[path],"d224577fca0f5f1d4bc44ffd39e4eaaddce70005c52c5c33d2c0062dae619707");
		assert.equal(sha256(canonicalJson({...sources,[path]: "d67d9777dced7529581838840a2e7f48ac9a1896bdf09d42da749839476050c5"})),perlSignaturePins[id].sources);
		assert.equal(sha256(await get(leaf)),"ff16a4609c95fc1cc7c91e497cb3282c3950a71776b3e022a09dbb8a00d2faa0");
		assert.equal(sha256(canonicalJson(sources)),repairedPerlSignatureHashes[id]);
	}
	return {sources,load,review,ordinary,client: {perl: client},bounds: {perl: bounds},configure: (root,route)=>configureComposer(cwd,root,id,route,review,ordinary,s.settings)};
}
/**
 * Check the installed signature clients across Perl configurations.
 *
 * @param id - Identifier of the selected test suite.
 * @param inputs - Pinned source files and tool inputs.
 * @param profile - Selected host and toolchain profile.
 * @param c - Recorded application or producer evidence.
 * @param configurations - Perl interpreter configurations under test.
 */
export function perlSignatureObserved(id,inputs,profile,c,configurations=perlProofConfigs)
{
	const s=perlSignatureSpec(id);assert.equal(profile,"perl");
	assert.ok(configurations.length&&configurations.every(k=>perlProofConfigs.includes(k))&&new Set(configurations).size===configurations.length);
	for(const v of [c.component,c.runtime])assert.match(v,/^[a-f0-9]{64}$/u);assert.notEqual(c.component,c.runtime);
	assert.deepEqual(c.installs.map(row=>[row.configuration,row.mode]),configurations.flatMap(c=>perlProofModes.map(m=>[c,m])));
	const observations=c.installs.map(row=>{
		assert.deepEqual([row.caller,row.probe,row.checks],[sha256(inputs.client.perl),sha256(inputs.bounds.perl),s.checks]);
		assert.deepEqual(row.cold,[s.original,s.boundary]);assert.deepEqual(row.relocated,row.cold);
		for(const role of ["component","runtime"])
{
			assert.equal(row.traces[role].archive,c[role]);assert.equal(row.traces[role].operation,row.mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
}
		return {configuration: row.configuration,mode: row.mode,checks: row.checks,cold: row.cold,relocated: row.relocated};
	});
	return {component: c.component,runtime: c.runtime,observations};
}
