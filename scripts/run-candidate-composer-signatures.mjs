/** @file Both Lean author routes; original and independent PHP callers in fresh offline Composer installations. */
import assert from "node:assert/strict";
import {runDirectFinHosts} from "./lib/run-direct-fin-hosts.mjs";
import {composerTools,runComposerPair} from "./lib/candidate-composer-install.mjs";
import {composerSignatures,composerSetting,phpSignaturePins,repairedPhpSignatureSources,composerInputs,configureComposer,composerDeclarations,composerModel,composerObservations} from "./lib/candidate-composer-signatures.mjs";
import {managedSignatureRevision} from "./lib/managed-signature-cold-build.mjs";

const [checkout,dest,id,...rest]=process.argv.slice(2);
assert.ok(checkout&&dest&&Object.hasOwn(composerSignatures,id),"Expected immutable checkout, new output directory or --preflight, and suite");
const product=managedSignatureRevision(rest),repair=rest.length===1,s=composerSignatures[id],inputs=await composerInputs(checkout,id,product);
const lane={
	name: "native PHP "+id
	, kind: "signature"
	, hosts: {"php-native": {target: "php-native"}}
	, settings: composerSetting(s)
	, ...phpSignaturePins[id],...repair?{sources: repairedPhpSignatureSources[id],captureTargets: ["php-native"]}:{},product
	, reviewSha: s.reviewPin??"9eeaf66d36179833abfec6748f5bf666760af36d29a7fcbe3577e99ab956d97e"
	, inputs: async()=>inputs
	, configure: (cwd,root,route,review)=>configureComposer(cwd,root,id,route,review,inputs.ordinary)
	, checkDeclarations: ir=>composerDeclarations(id,ir)
	, checkModel: (...args)=>composerModel(id,...args)
	, tools: composerTools
	, run: runComposerPair
	, observed: (...args)=>composerObservations(id,inputs,...args)
	, retainSecond: !repair
};
await runDirectFinHosts(checkout,dest,lane);
