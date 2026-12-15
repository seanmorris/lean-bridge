/** @file C# iterator credit requires two genuine NuGet selections, SDK-free launches and an independent replay. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {clrDialsProducer,checkClrDialsInstall} from "./candidate-clr-dials-archive.mjs";
import {clrDialsTree,clrDialsInputs,clrDialsPackage} from "./candidate-clr-immediate-install.mjs";
import {dialsInstalledKeys} from "./candidate-dials-installed-keys.mjs";
import {addPinnedSuiteCells} from "./candidate-pinned-suite-cells.mjs";
/**
 * Validate the installed evidence for C# synchronous iterator signatures.
 *
 * @param r - Recorded package and application evidence for C# synchronous iterator signatures.
 */
export function clrImmediateKeys(r)
{
	const clients=Object.fromEntries([["InstalledCursor.cs","native-immediate-cursor"],["Audit.cs","dotnet-sync-io"],["Boundary.cs","candidate-clr-immediate"]].map(([n,d])=>[n,readFileSync(new URL("../../tests/fixtures/"+d+"/"+n,import.meta.url))]));
	return dialsInstalledKeys(r,{
		producer: clrDialsProducer
		, scope: "installed-dotnet-synchronous-iterators"
		, profile: "dotnet"
		, original: [16322292416,16322302449]
		, trees: [clrDialsTree,"3da64ffcb0cb41fa74a1cc84099ac47c52f1bef7151d0688fc24ebd77fcb032e"]
		, sources: clrDialsInputs
		, builds: ["20104980d1dd89aa1a089625edc79e4223effe661417c6e8ca8c3b4c9e2c11f5","43872307d80023bb2d9bb4050d7bc68ba262fe8f08a93b0984722dcf5e5af812"]
		, /**
		 * Match the original and freshly installed NuGet artifacts to this build.
		 *
		 * @param s - Producer package and installation record.
		 * @param fresh - Independent installation of the same archives.
		 * @param i - Author route index in the pinned build list.
		 */
		inspect(s,fresh,i){
			const p=clrDialsPackage([s.package]),{assembly,native,inner}=s.install,images={assembly,native,inner};
			assert.equal(sha256(canonicalJson(images)),["078dc73f11db75d1d1598add319abf260a774d1794f19de2b4c8bdaaaf6a5fa9","dfeea2c4c71287ec4d1436e373a915740ddfdcb6a7b2bbb4dfd597007e41c2f4"][i]);
			for(const observation of [s.install,fresh])checkClrDialsInstall(observation,{package: p,...images},{clients});
			return {component: p.artifacts[0].sha256,runtime: p.runtimeIdentity};
		}
	});
}
/**
 * Register verified positions for C# synchronous iterator signatures.
 *
 * @param exact - Map from qualified matrix positions to their evidence.
 * @param ledger - Candidate ledger with the accepted receipt and upload identities.
 * @param read - Read the original receipt bytes by name.
 */
export function addClrImmediateCells(exact,ledger,read)
{
	if(!ledger.clrImmediate)return 0;
	assert.deepEqual(ledger.clrImmediate.verification,{run: 48379587038,job: 148573614455,artifact: 16322958326});
	return addPinnedSuiteCells(exact,ledger,read,{accepted: {immediate: ["clrImmediate","b63234c60dc75624c55a3af68e7ce5b2a6a9e4a9534606a0a42811b8c1cf9bf1"]},prefix: "clr-",keys: clrImmediateKeys});
}
