/** @file A shared JAR counts for two languages only when both independent clients actually ran. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {jvmDialsProducer,checkJvmDialsInstall} from "./candidate-jvm-dials-archive.mjs";
import {jvmDialsPackage,jvmDialsTree,jvmDialsInputs} from "./candidate-jvm-immediate-install.mjs";
import {dialsInstalledKeys} from "./candidate-dials-installed-keys.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
const load=(dir,n)=>readFileSync(new URL("../../tests/fixtures/"+dir+"/"+n,import.meta.url));
const facades={
	Api: "075ad8cca943443fe53c6659eb38472b11928f6897d53b347b39fe00bb7bbfc0"
	, LeanCursor: "54a81f1cfeb4b1c1bf6059dccca6601aac9ec0ee00b47ca8e7198bcad755efd5"
	, "kotlin/Api": "c139b895cf93ec9b2f658d02d943e587db98b9f420ab5705fdbe7f0252f0facf"
	, "kotlin/LeanSequence": "fec4afbc38ddd9537fd7751cf14d87ad97353ebae8e1e077d4a058e6881a9868"};
/**
 * Validate the installed evidence for JVM synchronous iterator signatures.
 *
 * @param r - Recorded package and application evidence for JVM synchronous iterator signatures.
 */
export function jvmImmediateKeys(r)
{
	const clients={};for(const n of ["InstalledCursor.java","InstalledCursor.kt"])clients[n]=load("native-immediate-cursor",n);
	for(const n of ["JavaCursorWitness.java","KotlinCursorWitness.kt"])clients[n]=load("candidate-jvm-immediate",n);
	return dialsInstalledKeys(r,{
		producer: jvmDialsProducer
		, scope: "installed-java-and-kotlin-synchronous-iterators"
		, profile: "maven"
		, trees: [jvmDialsTree,"f9b45f839241dad5792fe6c4113f292032fd3c77c6536a5601350548ef7ebc5a"]
		, original: [16315837165,16317570965]
		, builds: ["9e1573ba0f467b4f0487801bc85f186e9bf9228f0d2d13e85cb4424c1f91bff7","591accecb60558066b5237d056bc016912054343c11762d5158c28cc38d07c78"]
		, sources: jvmDialsInputs
		, /**
		 * Match the original and freshly installed Maven artifacts to this build.
		 *
		 * @param s - Producer package and installation record.
		 * @param fresh - Independent installation of the same archives.
		 * @param i - Author route index in the pinned build list.
		 */
		inspect(s,fresh,i){
			const p=jvmDialsPackage([s.package]),inner=["511ae621fcbd8e67abd4c367c11117bdd5f7f73c501ba46a93c980389cd3560f","e551e193465ff69c13b318742e0ccc4b8ac8103a183aaeccadb7811adbd3c1c7"][i];
			const archive={package: p,facades,inner,javac: "javac 22.0.2",kotlin: "info: kotlinc-jvm 2.2.0 (JRE 22.0.2+9)"};
			checkJvmDialsInstall(s.install,archive,{clients});checkJvmDialsInstall(fresh,archive,{clients});
			return {component: p.artifacts.find(a=>a.path.endsWith(".jar")).sha256,runtime: p.runtimeIdentity};
		}
	});
}
/**
 * Register verified positions for JVM synchronous iterator signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addJvmImmediateCells(exact,ledger,read)
{
	if(!ledger.jvmImmediate)return 0;
	assert.deepEqual(ledger.jvmImmediate.verification,{run: 48370794352,job: 148542167122,artifact: 16316962577});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {immediate: ["jvmImmediate","41cf583a73fb8b2e83cbe90f358836b6f39b29eae2e2948ad2240088259ede1c"]},prefix: "jvm-",keys: jvmImmediateKeys});
}
