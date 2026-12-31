/** @file Compare the two products' actual installed observations, without counting a historical witness twice. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {successorNpmProduct} from "./lib/candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./lib/workshop-package-repair.mjs";
import {installedNativeCallbackSubtypes} from "./lib/repaired-native-subtype-installs.mjs";
import {installedGaugeFields} from "./lib/repaired-gauge-installs.mjs";
import {repairedWorkerInstalls,installedPairedWorkerPositions} from "./lib/repaired-paired-worker-installs.mjs";
import {installedStockWorkshopCases} from "./lib/stock-workshop-evidence.mjs";
import {installedStockVariantFields} from "./lib/stock-variant-evidence.mjs";
import {installedStockPerlFin} from "./lib/stock-perl-fin-evidence.mjs";
import {installedStockPerlPackets} from "./lib/stock-perl-packet-batch.mjs";
import {installedStockPerlSignatureInstalls} from "./lib/stock-perl-signature-installs.mjs";
import {installedStockPortableFinPositions} from "./lib/stock-portable-fin-install-index.mjs";
import {retainedZendOwnerDeliveries} from "./lib/stock-zend-owner-qualification.mjs";
import {installedStockEnvelope} from "./lib/stock-recursive-envelope-evidence.mjs";
import {installedRepairedPulls} from "./lib/repaired-zend-pulls-installs.mjs";
import {qualifyStockNestedMaven} from "./lib/stock-nested-maven-evidence.mjs";
import {installedNestedWordFields} from "./lib/stock-nested-maven-word.mjs";
import {installedStockJvmRecursiveFields} from "./lib/stock-jvm-recursive-field-keys.mjs";
import {installedStockJvmDirectSubtype} from "./lib/stock-jvm-direct-subtype-keys.mjs";
import {installedStockNativePhpFin} from "./lib/stock-native-php-direct-fin-keys.mjs";
import {installedStockZendSignatures} from "./lib/stock-zend-signature-keys.mjs";
import {installedStockZendFin} from "./lib/stock-zend-direct-fin-keys.mjs";
import {installedStockCallbackCases} from "./lib/stock-zend-callback-keys.mjs";
import {installedStockScalarSubtypeCases} from "./lib/stock-zend-subtype-keys.mjs";
import {installedStockZendEnvelopeCases} from "./lib/stock-zend-envelope-keys.mjs";
import {installedStockGaugeFieldCases} from "./lib/stock-zend-gauge-keys.mjs";
import {installedStockZendTicketCases} from "./lib/stock-zend-ticket-keys.mjs";
import {installedPhpProofCases} from "./lib/php-proof-keys.mjs";
import {installedPerlProofCases} from "./lib/perl-proof-keys.mjs";
import {installedPerlCheckedCases} from "./lib/perl-checked-keys.mjs";
import {installedPerlDirectSubtypeCases} from "./lib/perl-direct-subtype-keys.mjs";
import {installedPerlEnvelopeCases} from "./lib/perl-envelope-keys.mjs";
import {installedPerlPairCases} from "./lib/perl-pair-keys.mjs";
import {installedPerlCursorCases} from "./lib/perl-cursor-keys.mjs";
import {installedPhpDialsCases} from "./lib/php-dials-keys.mjs";
import {installedRubyDialsCases} from "./lib/ruby-dials-keys.mjs";
import {installedRustDialsCases} from "./lib/rust-dials-keys.mjs";
import {installedRustJournalCases} from "./lib/rust-journal-keys.mjs";
import {installedPythonJournalCases} from "./lib/python-journal-keys.mjs";
import {installedPythonCountingCases} from "./lib/python-counting-keys.mjs";
import {installedPythonRackCases} from "./lib/python-rack-keys.mjs";
import {installedPythonNominalCases} from "./lib/python-nominal-keys.mjs";
import {installedStockRustPairCases} from "./lib/rust-pair-installed-keys.mjs";
import {installedStationFields} from "./lib/station-installed-keys.mjs";
import {installedPortableOwnerFields} from "./lib/portable-owner-installs.mjs";
import {installedStockPerlDirectFin} from "./lib/stock-perl-direct-fin-keys.mjs";
import {installedOptionReplyCases} from "./lib/stock-option-reply-installs.mjs";
import {partitionRepairProgress,repairedWorkshopCases,repairedWorkshopSettlementCases} from "./lib/workshop-package-repair-observations.mjs";
import {workshopIoCases} from "./lib/repaired-workshop-io.mjs";
import {repairedPortableReceipts,verifiedPortableRepairCases} from "./lib/repaired-portable-receipts.mjs";
import {repairedProofControlPositions} from "./lib/repaired-proof-control.mjs";
import {verifiedRepairedJvmCases} from "./lib/successor-jvm-corpus.mjs";
import {repairedRecursiveReceiptPositions} from "./lib/repaired-portable-recursive-receipt.mjs";
import {repairedNamedReceiptPositions} from "./lib/repaired-npm-client-observations.mjs";
import {verifiedRepairedCargoCases,verifiedRepairedNugetCases} from "./lib/repaired-system-receipts.mjs";
import {verifiedRepairedScriptedCases} from "./lib/repaired-scripted-receipts.mjs";
import {repairedFieldUploads,repairedSdkUploads,verifiedRepairedFieldCases,verifiedRepairedSdkCases} from "./lib/repaired-field-sdk-receipts.mjs";
import {repairedCheckedUploads,repairedNpmCheckedCases} from "./lib/repaired-npm-checked-receipts.mjs";
import {referenceReview,repairEvidenceWorklist,requireInstalledMatrix} from "./lib/repair-evidence-worklist.mjs";
import {repairedPortableResultCases} from "./lib/repaired-portable-result.mjs";
import {repairedPortableAliasCases} from "./lib/repaired-portable-alias.mjs";
import {verifiedRepairedNestedCases} from "./lib/repaired-portable-nested-observations.mjs";
import {repairedComposerInventory} from "./lib/repaired-composer-inventory.mjs";
import {repairedCpanInventory} from "./lib/repaired-cpan-inventory.mjs";
import {repairedTariffPositions} from "./lib/repaired-perl-tariff.mjs";
import {perlCorpusReceipts} from "./lib/successor-perl-observations.mjs";
import {repairedSignatureInventory} from "./lib/repaired-npm-signature-deliveries.mjs";
import {repairedNpmExchangePositions} from "./lib/repaired-npm-exchange-inventory.mjs";
import {installedTicketFieldPositions} from "./lib/repaired-ticket-field.mjs";
import {qualifiedSyncGapCases} from "./lib/repaired-npm-gap-inventory.mjs";
import {repairedCursorPositions} from "./lib/repaired-cursor-inventory.mjs";
import {pullsFailurePositions} from "./lib/repaired-pulls-failure-inventory.mjs";
import {repairedPhpWasmInventory} from "./lib/repaired-php-wasm-deliveries.mjs";
import {repairedJvmFieldInventory} from "./lib/repaired-jvm-field-inventory.mjs";
import {repairedNativeValueInventory} from "./lib/repaired-native-value-inventory.mjs";
import {repairedNativeOracleInventory,repairedOracleUploads} from "./lib/repaired-native-oracle-inventory.mjs";
import {repairedDotnetCollectionPositions,repairedRustCollectionPositions,repairedScriptedCollectionPositions} from "./lib/repaired-collection-inventory.mjs";
import {repairedManagedTicketPositions} from "./lib/repaired-managed-ticket-inventory.mjs";
import {repairedPortableTicketPositions} from "./lib/repaired-portable-ticket-inventory.mjs";
import {repairedPortableFinPositions} from "./lib/repaired-portable-direct-fin-inventory.mjs";
import {repairedSystemsNullPositions} from "./lib/repaired-systems-null-inventory.mjs";
import {repairedScriptingNullPositions} from "./lib/repaired-scripting-null-inventory.mjs";
import {repairedJvmWorkerPositions} from "./lib/repaired-jvm-worker-inventory.mjs";
import {repairedManagedNugetPositions,repairedManagedOwnedPositions} from "./lib/repaired-managed-owned-inventory.mjs";
import {repairedOwnedWitPositions} from "./lib/repaired-owned-wit-installs.mjs";
import {repairedWitObjectPositions} from "./lib/repaired-wit-object-installs.mjs";
import {repairedRecursiveInstalls} from "./lib/repaired-recursive-sdk.mjs";
import {installedNativeSiteInventory,repairedNativeSitePins} from "./lib/repaired-native-site-inventory.mjs";
import {installedRecursiveWitPositions} from "./lib/repaired-recursive-wit-inventory.mjs";
import {installedWitSitePins,installedWitSitePositions} from "./lib/repaired-wit-sites.mjs";
import {installedSpecializationCases,specializationInstallPins} from "./lib/repaired-specialization-inventory.mjs";
import {repairedPythonWorkerPositions} from "./lib/repaired-python-worker-installs.mjs";
import {installedRustWorkerInventory} from "./lib/repaired-rust-worker-installs.mjs";
import {installedRubyWorkerInventory} from "./lib/repaired-ruby-worker-installs.mjs";
import {installedPhpWorkerInventory} from "./lib/repaired-php-worker-inventory.mjs";
import {installedZendWorkerInventory} from "./lib/repaired-zend-worker-installs.mjs";
import {installedRecursiveZendInventory} from "./lib/repaired-zend-recursive-inventory.mjs";
import {installedRecursiveJvmInventory} from "./lib/repaired-jvm-recursive-inventory.mjs";
import {installedCpanWorkerInventory} from "./lib/repaired-cpan-worker-receipts.mjs";
import {installedPerlOwnedPositions} from "./lib/repaired-perl-owned-inventory.mjs";
import {installedPacketPositions} from "./lib/repaired-packet-installs.mjs";
import {installedZendPricePositions} from "./lib/repaired-zend-price-inventory.mjs";
import {structuralNpmPositions} from "./lib/repaired-structural-npm-inventory.mjs";
import {repairedRecordInventory} from "./lib/repaired-npm-record-inventory.mjs";
import {repairedNativeFunctionPositions} from "./lib/repaired-native-function-inventory.mjs";
import {repairedTariffFieldPositions} from "./lib/repaired-tariff-field-inventory.mjs";
import {repairedOwnerPositions} from "./lib/repaired-owner-inventory.mjs";
import {repairedWitInventory,witSdkParents} from "./lib/repaired-wit-deliveries.mjs";
import {managedRefinementReceiptCases} from "./lib/repaired-managed-refinement-deliveries.mjs";
import {compareDirectRepair,directCallSites,repairedDirectFile,repairedDirectParents} from "./lib/successor-direct-call-sites.mjs";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";

import {installedManagedNullBatch} from "./lib/repaired-managed-null-inventory.mjs";
import {installedStockSignatures} from "./lib/repaired-native-signature-inventory.mjs";
import {installedDependentSdks} from "./lib/repaired-dependent-sdk-inventory.mjs";
import {installedIteratorSdks} from "./lib/repaired-iterator-inventory.mjs";
import {installedManagedProof} from "./lib/repaired-managed-proof-inventory.mjs";
import {installedLanguageProof} from "./lib/repaired-language-proof-inventory.mjs";
import {installedPhpNullBatch} from "./lib/repaired-php-null-inventory.mjs";
import {checkNativeNullParity} from "./lib/repaired-native-null-parity.mjs";
import {installedRecursiveComposer} from "./lib/repaired-recursive-composer-inventory.mjs";
import {installedManagedSignatures} from "./lib/repaired-managed-signature-inventory.mjs";
import {installedClrWorkerPositions} from "./lib/repaired-clr-worker-inventory.mjs";
import {installedComposerSignatures} from "./lib/repaired-composer-signature-inventory.mjs";
import {installedManagedUnitPositions} from "./lib/repaired-managed-unit-inventory.mjs";
import {installedRecursivePerl} from "./lib/repaired-perl-recursive-installs.mjs";
import {installedNativeUnitPositions} from "./lib/repaired-native-unit-installs.mjs";
import {installedStockClrPacketPositions} from "./lib/stock-clr-packet-installs.mjs";
import {installedRepairedClrIterators,installedRepairedJvmIterators} from "./lib/repaired-managed-iterator-installs.mjs";
import {installedRepairedClrHostFields} from "./lib/repaired-clr-host-field-keys.mjs";
import {installedRepairedJvmHostFields} from "./lib/repaired-jvm-host-field-keys.mjs";
import {installedDirectSubtype} from "./lib/repaired-direct-subtype-installs.mjs";
import {installedPortableSignatures} from "./lib/repaired-portable-signature-installs.mjs";
import {qualifyRepairedRecursiveNuget} from "./lib/repaired-nuget-recursive-inventory.mjs";
import {installedNativeEffectReceipt,nativeEffectReceipts} from "./lib/repaired-native-effect-installs.mjs";
const options=process.argv.slice(2),worklist=options[0]==="--worklist",check=options[0]==="--check";
const processIndex=check&&options[1]==="--process-audits";
const review=processIndex&&options[2]==="--reference-review";
if(processIndex)assert.ok(options.length===2||(options.length===3&&(review||["--ids","--require-complete"].includes(options[2]))));
else assert.deepEqual(options,worklist?["--worklist"]:check?["--check"]:[]);
const cwd=fileURLToPath(new URL("../",import.meta.url));
const shape=rev=>execFileSync("git",["rev-parse",rev+":docs/type-surface.v1.json"],{cwd,encoding: "utf8"}).trim();
assert.equal(shape(workshopPackageProduct),shape(successorNpmProduct));
const previous=JSON.parse(execFileSync(process.execPath,["scripts/compare-unified-candidate-coverage.mjs","docs/evidence/successor-c601940","--full-worklist"],{cwd,maxBuffer: 64<<20}));
assert.equal(previous.product,successorNpmProduct);
const evidence=new URL("../docs/evidence/package-repair-f3376a0/",import.meta.url);
const bytes=f=>readFile(new URL(f,evidence));
const raw=await readFile(new URL("npm-workshop-objects-hosted.json",evidence)),settlement=await readFile(new URL("workshop-settlements-hosted.json",evidence));
const current=[...repairedWorkshopCases(raw),...repairedWorkshopSettlementCases(raw,settlement)];
const stockPerlSignaturePositions=await installedStockPerlSignatureInstalls(bytes,new Set(current));
current.push(...stockPerlSignaturePositions);
const portableBoundedCallbackPositions=await installedStockPortableFinPositions(bytes,new Set(current));
current.push(...portableBoundedCallbackPositions);
const {positions: repairedZendOwnerPositions}=await retainedZendOwnerDeliveries(bytes,new Set(current));
current.push(...repairedZendOwnerPositions);
// Compare the exact buffers passed to the package validators, not a second read.
const nullRecords={};
const nullBytes=async name=>{
	const data=await bytes(name);
	nullRecords[name]=JSON.parse(data);
	return data;
};
current.push(...await installedManagedNullBatch(nullBytes,new Set(current)));
current.push(...await installedPhpNullBatch(nullBytes,new Set(current)));
current.push(...await installedRecursiveComposer(bytes,new Set(current)));
current.push(...await installedManagedSignatures(bytes,new Set(current)));
current.push(...await installedClrWorkerPositions(bytes,new Set(current)));
const recursiveNuget=await bytes("nuget-recursive-installs.json");assert.equal(sha256(recursiveNuget),"99e9e046626afb191bb3eb4b48f4a3fca3776db64a23464f7eda289ec1ceee64");
current.push(...await qualifyRepairedRecursiveNuget(JSON.parse(recursiveNuget),new Set(current)));
for(const suite of Object.keys(nativeEffectReceipts))current.push(...await installedNativeEffectReceipt(suite,await bytes("native-"+suite+".json"),new Set(current)));
for(const cohort of Object.keys(specializationInstallPins))current.push(...await installedSpecializationCases(cohort,bytes,new Set(current)));
const io=await readFile(new URL("workshop-immediate-io.json",evidence));assert.equal(sha256(io),"ab94929a6e8f0bdf38bb768c6af81c13287320413cd2cc56d1e04bc331bc97d6");
const immediate=JSON.parse(io),ioIds=workshopIoCases(raw,immediate);assert.deepEqual(immediate.positions,ioIds);current.push(...ioIds);
const directRaw=await bytes("direct-callable-sites.json"),direct=JSON.parse(directRaw),directIds=[],priorDirect=await bytes("../successor-c601940/direct-callable-sites.json");
assert.equal(sha256(directRaw),"d19c6ea859e9c4026a98387fb6bd52c326bbc4b39662fde2fcb6fcd4255ba4d5");
assert.equal(direct.scope,"installed-repaired-direct-callable-sites");assert.deepEqual(Object.keys(direct.cases).sort(),Object.keys(repairedDirectParents).sort());
for(const [key,r] of Object.entries(direct.cases))
{
	const p=JSON.parse(await bytes(repairedDirectFile(key)));assert.deepEqual(direct.comparisons[key],compareDirectRepair(priorDirect,key,p,r));
	const ids=directCallSites(key,p,r,true);assert.deepEqual(ids,r.positions);directIds.push(...ids);
}
assert.deepEqual(directIds.sort(),direct.positions);current.push(...directIds);
current.push(...verifiedRepairedNestedCases(await bytes("../candidate-226b7fe8/portable-nested-records.json"),await bytes("portable-nested.json")));
for(const kind of ["fin","subtype"])current.push(...managedRefinementReceiptCases(kind,await bytes("../candidate-226b7fe8/managed-callback-"+kind+".json"),await bytes("managed-callback-"+kind+".json")));
const composer=await bytes("native-php-corpus-hosted.json");assert.equal(sha256(composer),"d9128279dac27b0a83825fa3448385adf9a1bd4964c3f404074497e8ec7cfc18");
const php=JSON.parse(composer);assert.equal(php.scope,"repaired-installed-native-composer-corpus");
const phpSites=repairedComposerInventory(await bytes("../successor-c601940/native-php-corpus-hosted.json"),php.suites);assert.deepEqual(php.positions,phpSites);current.push(...phpSites);
const cpan=await bytes("cpan-corpus-hosted.json");assert.equal(sha256(cpan),"ef3f0e36d23b1b57ab16da2046bd3e56bd83675699281272d325871487d18072");
const perl=JSON.parse(cpan);assert.equal(perl.scope,"reinstalled-three-suite-cpan-corpus");
const earlierPerl=Object.fromEntries(await Promise.all(Object.keys(perlCorpusReceipts).map(async s=>[s,await bytes("../successor-c601940/"+s+"-hosted.json")])));
const perlSites=repairedCpanInventory(earlierPerl,priorDirect,perl.suites);assert.deepEqual(perl.positions,perlSites);current.push(...perlSites);
const signatures=await bytes("npm-signatures.json");assert.equal(sha256(signatures),"2be5f79d97c2efcb92d701a4f0b1c57fa443e5f20c3ce8f8efa00b36b122f4f5");
current.push(...repairedSignatureInventory(await bytes("../successor-c601940/npm-signatures-hosted.json"),JSON.parse(signatures)));
const syncRaw=await bytes("npm-sync-gaps.json");assert.equal(sha256(syncRaw),"1afe72d73175838321fd77f0b4fa125ba53d92c240d5ba30554a818fe5cbf95a");
const sync=JSON.parse(syncRaw),gapParents=Object.fromEntries(await Promise.all(["Pulls","Gauge"].map(async k=>[k,await bytes("../candidate-226b7fe8/npm-"+k.toLowerCase()+".json")])));
current.push(...qualifiedSyncGapCases(gapParents,sync));
const cursorRaw=await bytes("async-cursor.json");assert.equal(sha256(cursorRaw),"25c2afaa491bf4990a3c3f7cfb8773a2fbd54be512c3fe3874b7c43f01e6e291");
current.push(...repairedCursorPositions(await bytes("../candidate-226b7fe8/npm-workshop-cursor.json"),JSON.parse(cursorRaw),new Set(current)));
const faultsRaw=await bytes("pulls-failures.json");assert.equal(sha256(faultsRaw),"51135059e00eec7183d5929dc6eae72dad7b4fb8ac27476aee842aca1ec1aab8");
const faults=JSON.parse(faultsRaw),faultIds=pullsFailurePositions(sync.suites.Pulls,faults);assert.deepEqual(faultIds,faults.positions);current.push(...faultIds);
const wasm=await bytes("php-wasm-corpus-hosted.json");assert.equal(sha256(wasm),"6b8c44336572a0ef0a36b0e5c35cbc957843410212cef770c7835e3059a65c3f");
current.push(...repairedPhpWasmInventory(await bytes("../successor-c601940/php-wasm-corpus-hosted.json"),JSON.parse(wasm)));
const wit=await bytes("wit-sdk.json");assert.equal(sha256(wit),"7ceb7b81bed6a9f89d799006bb030eaf4b0aa5a8777d5d830349ae8846260f64");
const sdkParents=Object.fromEntries(await Promise.all(Object.keys(witSdkParents).map(async k=>[k,await bytes("../successor-c601940/wit-sdk/"+k+"-hosted.json")])));
current.push(...repairedWitInventory(sdkParents,JSON.parse(wit)));
const corpus=await bytes("npm-original-corpus.json");
for(const suite of Object.keys(repairedCheckedUploads))
	current.push(...repairedNpmCheckedCases(suite,await bytes("npm-"+suite+".json"),await bytes("../successor-c601940/npm-"+suite+"-hosted.json"),corpus));
for(const suite of Object.keys(repairedFieldUploads))
	current.push(...verifiedRepairedFieldCases(suite,await bytes("npm-"+suite+"-fields.json"),await bytes("../successor-c601940/npm-"+suite+"-fields-hosted.json"),corpus));
for(const suite of Object.keys(repairedSdkUploads))
	current.push(...verifiedRepairedSdkCases(suite,await bytes(suite+"-sdk.json"),await bytes("../successor-c601940/native-callbacks/"+suite+"-hosted.json")));
current.push(...verifiedRepairedJvmCases(await readFile(new URL("../successor-c601940/jvm-corpus-hosted.json",evidence)),await readFile(new URL("jvm-corpus-hosted.json",evidence))));
const recursive=await readFile(new URL("portable-recursive.json",evidence));assert.equal(sha256(recursive),"2b7a4195565515438801bf9a1e28f10f8482159bec8c99e843df13a3a1b9dac0");
current.push(...repairedRecursiveReceiptPositions(JSON.parse(recursive)));
const aliases=await readFile(new URL("portable-alias-callbacks.json",evidence));assert.equal(sha256(aliases),"703d7acdeabf7e32c13e4bc981b25cc940271af78f368f84dd0bd7d42fb9ad14");
const aliasWitness=JSON.parse(aliases),aliasSites=repairedPortableAliasCases(recursive,aliasWitness);assert.deepEqual(aliasSites,aliasWitness.positions);current.push(...aliasSites);
const npm=await readFile(new URL("npm-named-corpus.json",evidence));assert.equal(sha256(npm),"319b77ca120be3c7c3478aa476d94dc3277eb3a1a51fc366965aa6e64b845e17");
current.push(...repairedNamedReceiptPositions(await readFile(new URL("npm-original-corpus.json",evidence)),JSON.parse(npm)));
current.push(...verifiedRepairedNugetCases(await readFile(new URL("nuget-corpus-hosted.json",evidence)),await readFile(new URL("../successor-c601940/nuget-corpus-hosted.json",evidence))));
current.push(...verifiedRepairedCargoCases(await readFile(new URL("cargo-corpus-hosted.json",evidence)),await readFile(new URL("../successor-c601940/cargo-corpus-hosted.json",evidence))));
for(const [profile,target] of [["ruby","rubygems"],["python","pypi"]])
	current.push(...verifiedRepairedScriptedCases(profile,await readFile(new URL(target+"-corpus-hosted.json",evidence)),await readFile(new URL("../successor-c601940/"+target+"-corpus-hosted.json",evidence))));
for(const suite of Object.keys(repairedPortableReceipts))
	current.push(...verifiedPortableRepairCases(suite,await readFile(new URL("portable-"+suite+".json",evidence))));
for(const [file,parent,pin,field] of [
	["subtype-export-result","callback-subtype","627aa5b323b58ae6a2236b7c357ae898e26152ff8dbd3cff477dab7e23c29139",false]
	, ["weighted-subtype-field","callback-checked-record","4f184bc61c79222c0512b9be8dbd761d30d7b5c56bd7e937f377c306ea903ade",true]
]){
	const raw=await readFile(new URL("portable-"+file+".json",evidence));assert.equal(sha256(raw),pin);
	const witness=JSON.parse(raw),ids=repairedPortableResultCases(await readFile(new URL("portable-"+parent+".json",evidence)),witness,field);assert.deepEqual(ids,witness.positions);current.push(...ids);
}
const jvmRaw=await bytes("jvm-fields.json");assert.equal(sha256(jvmRaw),"3338ad333b81b07445c2c2c48e6175a80bd606baa4f09dab6e959e543b20da1f");
const jvmFields=JSON.parse(jvmRaw),fieldFacts=repairedJvmFieldInventory(await bytes("../successor-c601940/jvm-fields-hosted.json"),jvmFields);
assert.deepEqual([fieldFacts.positions,fieldFacts.deliveries],[jvmFields.positions,jvmFields.deliveries]);current.push(...fieldFacts.positions);
const nativeRaw=await bytes("native-values.json");assert.equal(sha256(nativeRaw),"4464aa5de06eb9bd8ede66adbec94e19dd104c2647b6850dfa22b1af90415f54");
const nativeParents=Object.fromEntries(await Promise.all(["collections","compounds"].map(async s=>[s,await bytes("../successor-c601940/native-values/"+s+"-hosted.json")])));
current.push(...repairedNativeValueInventory(nativeParents,JSON.parse(nativeRaw),new Set(current)));
const ticketRaw=await bytes("managed-exchange.json");assert.equal(sha256(ticketRaw),"19bc549fc913eb0af6a35d43af7cdb56b980f2e344d6ef71e31204255751c29a");
current.push(...repairedManagedTicketPositions(await bytes("../successor-c601940/managed-exchange-hosted.json"),await bytes("managed-ticket-install-controls.json"),JSON.parse(ticketRaw)));
const portableNamed=await bytes("portable-ticket-installs.json");assert.equal(sha256(portableNamed),"7e7a53ac265b72b36da9f5f6d7d7d09c8d23c358e5e1eb6b3da4bcf9ef51ea45");
const portableParents={base: await bytes("../successor-c601940/portable-exchange-base-hosted.json"),fields: await bytes("../successor-c601940/portable-fields-hosted.json"),control: await bytes("portable-ticket-install-controls.json")};
current.push(...repairedPortableTicketPositions(portableParents,ticketRaw,await bytes("portable-ticket-hosted.json"),JSON.parse(portableNamed),new Set(current)));
const finRaw=await bytes("portable-direct-fin.json");assert.equal(sha256(finRaw),"43d810e78b7dfec41bcaa480ad1ce7144f62a52f15649b7b3ec37f94d9f18af1");
current.push(...repairedPortableFinPositions(await bytes("../candidate-226b7fe8/portable-direct-fin.json"),await bytes("portable-direct-fin-install-controls.json"),JSON.parse(finRaw),new Set(current)));
const nullableRaw=await nullBytes("systems-host-null.json");assert.equal(sha256(nullableRaw),"b2b44d025fc35c0f7380005c94cb1a0862e4d214cd19765185afe7c8615762c6");
current.push(...repairedSystemsNullPositions(await bytes("../candidate-226b7fe8/systems-host-null.json"),await bytes("../successor-c601940/systems-host-null.json"),await bytes("systems-null-cargo-controls.json"),JSON.parse(nullableRaw),new Set(current)));
const scriptingRaw=await nullBytes("scripting-host-null.json");assert.equal(sha256(scriptingRaw),"a79c9d0302c1052ad11c97e8afe84f60ff3ed49bc36a0a6dff0d4e4eae2380fd");
const scriptingControls=Object.fromEntries(await Promise.all(["ordinary","reviewed"].map(async route=>[route,await bytes("scripting-null-"+route+"-control.json")])));
current.push(...repairedScriptingNullPositions(await bytes("../successor-c601940/scripting-host-null-hosted.json"),scriptingControls,JSON.parse(scriptingRaw),new Set(current)).positions);
checkNativeNullParity(nullRecords);
const jvmEarlier=key=>bytes("../candidate-226b7fe8/jvm-"+key+".json"),jvmCurrent=key=>bytes("jvm-worker-"+key+".json");
const jvmInstalled=await jvmCurrent("installs");assert.equal(sha256(jvmInstalled),"3c8abc19128293f83e572c2dd7484d21d6fd8caf66c35edbc4790b57b263c0bd");
current.push(...repairedJvmWorkerPositions({
	old: await jvmEarlier("workers")
	, delivery: await jvmEarlier("worker-delivery")
	, oldCursors: await jvmEarlier("async-iterators")
	, builds: await jvmCurrent("builds")
	, control: await jvmCurrent("install-controls")
	, cursors: await jvmCurrent("cursor-interfaces")
	, fresh: jvmInstalled},new Set(current)));
const installedNuget=await bytes("owned-nuget-installs.json");assert.equal(sha256(installedNuget),"27c7a7f6308856f7e99bd6e4ca3263172a1eb3447032f5a7825f210395b253d0");
current.push(...repairedManagedNugetPositions(await bytes("../candidate-226b7fe8/owned-nuget.json"),await bytes("owned-nuget-install-controls.json"),await bytes("owned-nuget.json"),installedNuget,new Set(current)));
const ownedJvm=await bytes("owned-maven-installs.json");assert.equal(sha256(ownedJvm),"aedb8815aadc62b5bc2fd2e530c518ff3a67ba454ced7b53193d9935208daa29");
current.push(...repairedManagedOwnedPositions("jvm",await bytes("../candidate-226b7fe8/owned-maven.json"),await bytes("owned-maven-install-controls.json"),await bytes("owned-maven.json"),ownedJvm,new Set(current)));
const ownedPhp=await bytes("owned-composer-installs.json");assert.equal(sha256(ownedPhp),"00739a8bf4e9e84bc14a2df9a79d73a28cf1286a8bee7dfdd675602579bf8f8f");
current.push(...repairedManagedOwnedPositions("php",await bytes("../candidate-226b7fe8/owned-native-php.json"),await bytes("owned-composer-install-controls.json"),await bytes("owned-composer.json"),ownedPhp,new Set(current)));
const ownedWit=await bytes("owned-wit.json");assert.equal(sha256(ownedWit),"9c2446091d0e8713df4b797e2407a492a36756a223140823bb5d0e31a93509da");
current.push(...await repairedOwnedWitPositions(await bytes("owned-wit-install-controls.json"),ownedWit,new Set(current)));
const witObjects=await bytes("wit-objects.json");assert.equal(sha256(witObjects),"9df29730eb5b22cf38060e2193940640b9db983719b169d9f13250b325a7ae0e");
current.push(...await repairedWitObjectPositions(await bytes("../successor-c601940/wit-objects-hosted.json"),witObjects,new Set(current)));
const recursiveSDK=await bytes("native-recursive-sdk.json");assert.equal(sha256(recursiveSDK),"854b08df2094abf43557ec7d885bd6c18248e44ad56ea20f1d48ee4756cae1e3");
const recursiveSites=await repairedRecursiveInstalls(JSON.parse(recursiveSDK));assert.ok(recursiveSites.every(k=>!current.includes(k)));current.push(...recursiveSites);
for(const suite of ["direct-proof","nested-records"])
{
	const name="npm-"+suite;
	current.push(...repairedRecordInventory(suite,await bytes("../successor-c601940/"+name+"-hosted.json"),await bytes(name+"-install-control.json"),await bytes("npm-original-corpus.json"),await bytes(name+".json"),new Set(current)).positions);
}
const functionRaw=await bytes("native-functions.json");assert.equal(sha256(functionRaw),"1c89b52026a78db978f81afa1fcb71d65d51863ecd0d2bbf62cf3e904e3d93f4");
current.push(...repairedNativeFunctionPositions(await bytes("../successor-c601940/native-functions-hosted.json"),await bytes("native-functions-install-controls.json"),JSON.parse(functionRaw),new Set(current)));
const fieldRaw=await bytes("native-tariff-fields.json");assert.equal(sha256(fieldRaw),"948a643af546eda11f25088147cbef7498798e232aba6bafe0a5497dfacf3e4e");
current.push(...await repairedTariffFieldPositions(await bytes("../successor-c601940/native-tariff-fields-hosted.json"),await bytes("native-tariff-field-controls.json"),functionRaw,JSON.parse(fieldRaw),new Set(current)));
const ownerRaw=await bytes("native-ownership.json");assert.equal(sha256(ownerRaw),"0b0f904d90b27b5ca072dac084ecb312988d92825b4c80bd516693a17d777502");
current.push(...repairedOwnerPositions(await bytes("../successor-c601940/native-ownership-hosted.json"),await bytes("native-ownership-install-controls.json"),JSON.parse(ownerRaw),new Set(current)).positions);
const oracleRaw=await bytes("native-oracles.json");assert.equal(sha256(oracleRaw),"4bb278ad37cc19a41f40fc592f70ae2c9047203d8e7dec74aa27fdda410533ec");
const oracleParents=Object.fromEntries(await Promise.all(Object.keys(repairedOracleUploads).map(async pair=>{
	const file=pair.replace("/","-")+"-hosted.json";return [pair,await Promise.all(["","scripted-oracle/"].map(dir=>bytes("../successor-c601940/"+dir+file)))];
})));
current.push(...repairedNativeOracleInventory(oracleParents,JSON.parse(oracleRaw),new Set(current)));
const dotnetFields=await bytes("dotnet-collections.json");assert.equal(sha256(dotnetFields),"960a0b9c70a5b9d2ac59bda690a6a1cee42b1f93f73d6869a1449e618a9535e3");
current.push(...repairedDotnetCollectionPositions(await bytes("../successor-c601940/dotnet-collections-hosted.json"),await bytes("dotnet-collections-control.json"),JSON.parse(dotnetFields),new Set(current)));
const rustFields=await bytes("rust-collections.json");assert.equal(sha256(rustFields),"2c1819a01f0596b4a433b37f4b5597662e86774eedeafbcec89e51cc5f1cc37d");
current.push(...repairedRustCollectionPositions(await bytes("../successor-c601940/rust-collections-hosted.json"),await bytes("rust-collections-control.json"),JSON.parse(rustFields),new Set(current)));
for(const [host,pin] of [["ruby","58f473df2cdf6eb4d5ac7856a87eb331d5288feb91ddeb1186f66f5b724b606a"],["python","fc42e8cdaf72b16fb6a41c65f90dbb6fe8b68b028d2e734a62b1ee12e104f8f1"]])
{
	const name=host+"-collections",raw=await bytes(name+".json");assert.equal(sha256(raw),pin);
	current.push(...repairedScriptedCollectionPositions(host,await bytes("../successor-c601940/"+name+"-hosted.json"),await bytes(name+"-control.json"),JSON.parse(raw),new Set(current)));
}
const exchangeRaw=await bytes("npm-exchanges.json");assert.equal(sha256(exchangeRaw),"d55d737d4f77e129d5fa58469d08897ba315f64bf474dacb905fd851f9c51a60");
const exchanges=JSON.parse(exchangeRaw),exchangeParents=Object.fromEntries(await Promise.all(["ticket","tariff","application-callbacks"].map(async s=>[s,await bytes("../successor-c601940/npm-"+s+"-exchange-hosted.json")])));
current.push(...repairedNpmExchangePositions(exchangeParents,exchanges,new Set(current)));
const ticketFieldRaw=await bytes("npm-ticket-field.json");assert.equal(sha256(ticketFieldRaw),"7ba11f77d12898f20bb057cc92eb5f5d562d93e2e0a62ddb2bbb831f81c61fbc");
const ticketField=JSON.parse(ticketFieldRaw),ticketFieldIds=installedTicketFieldPositions(exchangeParents.ticket,canonicalJson(exchanges.suites.ticket),await bytes("../candidate-226b7fe8/npm-ticket-field.json"),ticketField,false);
assert.deepEqual(ticketFieldIds,ticketField.positions);current.push(...ticketFieldIds);
const cpanTariff=await bytes("perl-tariff.json");assert.equal(sha256(cpanTariff),"e6ddd600d6a44ad8c11b2b1f4daf7aef969a5066ef4bde6eefdcfc0264df9478");
const tariffCells=await repairedTariffPositions(JSON.parse(cpanTariff));for(const cell of tariffCells)assert.ok(!current.includes(cell),cell);current.push(...tariffCells);
for(const suite of Object.keys(repairedNativeSitePins))
	current.push(...await installedNativeSiteInventory(suite,await bytes("native-sites-"+suite+".json"),new Set(current)));
current.push(...await installedRecursiveWitPositions(await bytes("../successor-c601940/wit-recursive-sdk-hosted.json"),await bytes("wit-recursive-install-control.json"),await bytes("wit-recursive-sdk.json"),new Set(current)));
for(const key of Object.keys(installedWitSitePins))current.push(...await installedWitSitePositions(key,bytes,new Set(current)));
const structuralNpm=await bytes("structural-npm.json");assert.equal(sha256(structuralNpm),"ab880daa338f834b2c48883b9f4fc1ad24ed6869e453768dbac0d8a2342bcdd9");
current.push(...structuralNpmPositions(JSON.parse(structuralNpm),await bytes("npm-original-corpus.json"),new Set(current)));
const workerWheels=await bytes("python-workers.json");assert.equal(sha256(workerWheels),"4bd61ef69f8a5b57fe8b35bd68c208e3c6c70716cab108b62b285e71b355df05");
const workerIds=await repairedPythonWorkerPositions(JSON.parse(workerWheels));for(const k of workerIds)assert.ok(!current.includes(k),k);current.push(...workerIds);
current.push(...await installedRustWorkerInventory(await bytes("rust-workers.json"),new Set(current)));
current.push(...await installedRubyWorkerInventory(await bytes("ruby-workers.json"),new Set(current)));
current.push(...await installedPhpWorkerInventory(await bytes("php-workers.json"),new Set(current)));
current.push(...await installedZendWorkerInventory(await bytes("zend-workers.json"),new Set(current)));
current.push(...await installedRecursiveZendInventory(await bytes("zend-recursive-installs.json"),new Set(current)));
current.push(...await installedRecursiveJvmInventory(await bytes("jvm-recursive-installs.json"),new Set(current)));
current.push(...await installedCpanWorkerInventory(await bytes("perl-worker-installs.json"),new Set(current)));
current.push(...await installedPerlOwnedPositions(bytes,new Set(current)));
current.push(...await installedPacketPositions(bytes,new Set(current)));
current.push(...await installedZendPricePositions(bytes,new Set(current)));
current.push(...await installedStockSignatures(bytes,new Set(current)));
current.push(...await installedDependentSdks(bytes,new Set(current)));
current.push(...await installedIteratorSdks(bytes,new Set(current)));
current.push(...await installedManagedProof(bytes,new Set(current)));
current.push(...await installedLanguageProof(bytes,new Set(current)));
current.push(...await installedComposerSignatures(bytes,new Set(current)));
current.push(...await installedManagedUnitPositions(bytes,new Set(current)));
current.push(...await installedRecursivePerl(bytes,new Set(current)));
current.push(...await installedNativeUnitPositions(bytes,new Set(current)));
current.push(...await installedDirectSubtype(bytes,new Set(current)));
current.push(...await installedPortableSignatures(bytes,new Set(current)));
current.push(...await installedNativeCallbackSubtypes(bytes,new Set(current)));
current.push(...await installedGaugeFields(bytes,new Set(current)));
for(const host of Object.keys(repairedWorkerInstalls))current.push(...await installedPairedWorkerPositions(host,bytes,new Set(current)));
current.push(...await installedStockWorkshopCases(bytes,new Set(current)));
current.push(...await installedStockVariantFields(bytes,new Set(current)));
current.push(...await installedStockPerlFin(bytes,new Set(current)));
current.push(...await installedStockPerlPackets(bytes,new Set(current)));
current.push(...await installedStockEnvelope(bytes,new Set(current)));
current.push(...await installedRepairedPulls(bytes,new Set(current)));
current.push(...await qualifyStockNestedMaven(JSON.parse(await bytes("nested-maven-stock-controls.json")),JSON.parse(await bytes("nested-maven-stock-installs.json")),new Set(current)));
current.push(...await installedNestedWordFields(await bytes("nested-maven-stock-installs.json"),await bytes("maven-subtype-fields.json"),new Set(current)));
current.push(...installedStockJvmRecursiveFields(await bytes("../candidate-226b7fe8/jvm-recursive-field.json"),await bytes("maven-recursive-field-installs.json"),new Set(current)));
current.push(...installedStockJvmDirectSubtype(await bytes("maven-direct-subtype-installs.json"),new Set(current)));
current.push(...installedStockNativePhpFin(await bytes("../candidate-226b7fe8/php-direct-fin.json"),await bytes("php-direct-fin-installs.json"),new Set(current)));
current.push(...await installedStockZendSignatures(bytes,new Set(current)));
current.push(...installedStockZendFin(await bytes("../candidate-226b7fe8/zend-direct-fin.json"),await bytes("zend-direct-fin-installs.json"),new Set(current)));
current.push(...await installedStockCallbackCases(bytes,new Set(current)));
current.push(...installedStockScalarSubtypeCases(await bytes("zend-subtype-installs.json"),new Set(current)));
current.push(...installedStockZendEnvelopeCases(await bytes("zend-envelope-installs.json"),new Set(current)));
current.push(...await installedStockGaugeFieldCases(await bytes("zend-gauge-installs.json"),new Set(current)));
current.push(...installedStockZendTicketCases(await bytes("zend-ticket-installs.json"),new Set(current)));
current.push(...installedPhpProofCases(await bytes("php-proof-control.json"),await bytes("php-proof-installs.json"),new Set(current)));
current.push(...installedPerlProofCases(await bytes("perl-proof-control.json"),await bytes("perl-proof-installs.json"),new Set(current)));
current.push(...installedPerlCheckedCases(await bytes("perl-checked-control.json"),await bytes("perl-checked-installs.json"),new Set(current)));
current.push(...installedPerlDirectSubtypeCases(await bytes("perl-direct-subtype-control.json"),await bytes("perl-direct-subtype-installs.json"),new Set(current)));
current.push(...installedPerlEnvelopeCases(await bytes("perl-envelope-control.json"),await bytes("perl-envelope-installs.json"),new Set(current)));
current.push(...installedPerlPairCases(await bytes("perl-pair-control.json"),await bytes("perl-pair-installs.json"),new Set(current)));
current.push(...installedPerlCursorCases(await bytes("perl-cursor-control.json"),await bytes("perl-cursor-installs.json"),new Set(current)));
current.push(...installedPhpDialsCases(await bytes("php-dials-control.json"),await bytes("php-dials-installs.json"),new Set(current)));
current.push(...installedRubyDialsCases(await bytes("ruby-dials-control.json"),await bytes("ruby-dials-installs.json"),new Set(current)));
current.push(...installedRustDialsCases(await bytes("rust-dials-control.json"),await bytes("rust-dials-installs.json"),new Set(current)));
current.push(...installedRustJournalCases(await bytes("rust-journal-control.json"),await bytes("rust-journal-installs.json"),new Set(current)));
current.push(...installedPythonJournalCases(await bytes("python-journal-control.json"),await bytes("python-journal-installs.json"),new Set(current)));
current.push(...installedPythonCountingCases(await bytes("python-counting-control.json"),await bytes("python-counting-installs.json"),new Set(current)));
current.push(...installedPythonRackCases(await bytes("python-rack-control.json"),await bytes("python-rack-installs.json"),new Set(current)));
current.push(...installedPythonNominalCases(await bytes("python-nominal-control.json"),await bytes("python-nominal-installs.json"),new Set(current)));
current.push(...installedStockRustPairCases(await bytes("rust-pair-control.json"),await bytes("rust-pair-installs.json"),new Set(current)));
current.push(...installedStationFields(await bytes("station-control.json"),await bytes("station-installs.json"),new Set(current)));
current.push(...installedPortableOwnerFields(await bytes("portable-owner-controls.json"),await bytes("portable-owner-installs.json"),new Set(current)));
current.push(...installedStockPerlDirectFin(await bytes("../candidate-226b7fe8/perl-direct-fin.json"),await bytes("perl-direct-fin-installs.json"),new Set(current)));
current.push(...await installedOptionReplyCases(bytes,new Set(current)));
current.push(...await installedStockClrPacketPositions(bytes,new Set(current)));
current.push(...installedRepairedClrIterators(await bytes("../candidate-226b7fe8/clr-immediate.json"),await bytes("nuget-iterator-installs.json"),new Set(current)));
current.push(...installedRepairedJvmIterators(await bytes("../candidate-226b7fe8/jvm-immediate.json"),await bytes("maven-iterator-installs.json"),new Set(current)));
current.push(...installedRepairedClrHostFields(await bytes("../candidate-226b7fe8/clr-host-fields.json"),await bytes("nuget-host-field-installs.json"),new Set(current)));
current.push(...installedRepairedJvmHostFields(await bytes("../candidate-226b7fe8/jvm-host-fields.json"),await bytes("maven-host-field-installs.json"),new Set(current)));
const summary=partitionRepairProgress(Object.keys(previous.matched),previous.remaining.map(r=>r.id),current);
assert.equal(summary.installable+previous.compilerOnly,previous.required);
const proof=await readFile(new URL("proof-refusal-control.json",evidence));assert.equal(sha256(proof),"d829c3ca87acfe7347fcd1c6b824d102eae51d7995e71f0392f70a17a4e3c897");
const controls=repairedProofControlPositions(JSON.parse(proof),await readFile(new URL("../successor-c601940/proof-refusal-control-hosted.json",evidence)));
const installs=new Set([...Object.keys(previous.matched),...previous.remaining.map(r=>r.id),...current]);
assert.ok(controls.every(k=>!installs.has(k)));assert.equal(controls.length,previous.compilerOnly);
const report={
	product: workshopPackageProduct
	, earlierProduct: previous.product
	, ...summary
	, earlierCompilerOnly: previous.compilerOnly
	, compilerControlsVerifiedOnRepair: controls.length
	, stockPerlSignaturePositions
	, portableBoundedCallbackPositions
	, repairedZendOwnerPositions
};
if(worklist)report.worklist=repairEvidenceWorklist(previous.matched,previous.remaining,current);
if(check)
{
	const inventory=JSON.parse(await readFile(new URL("../docs/type-surface.v1.json",import.meta.url)));
	report.profiles=requireInstalledMatrix(inventory,current,controls);
	assert.equal(summary.needsRepairedEvidence,0);
	if(processIndex)
	{
		const {reconcileProcessGroups,retainedProcessGroups,requireCompleteProcessAudit}=await import("./lib/stock-process-reconciliation.mjs");
		const index=reconcileProcessGroups(current,await retainedProcessGroups(),review||options[2]==="--ids"||options[2]==="--require-complete");
		if(review||options[2]==="--require-complete")
		{
			requireCompleteProcessAudit(index,summary.installable);
			const {checkInstalledReference}=await import("./lib/installed-reference.mjs");
			await checkInstalledReference(inventory,index);
			if(!review)
				for(const field of ["cases","other","originalCases","remaining"])delete index[field];
		}
		if(review)
		{
			const {readTypeSurfaceContract,typeSurfaceCells}=await import("../src/adoption/type-surface.mjs");
			const {document,...contracts}=await readTypeSurfaceContract();
			assert.deepEqual(document,inventory,"Type inventory changed during review");
			report.referenceReview=referenceReview(typeSurfaceCells(document,contracts),index);
		}
		else report.processAuditIndex=index;
	}
}
console.log(JSON.stringify(report,null,2));
