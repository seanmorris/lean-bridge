/** @file Join authenticated successor calls to the complete inventory, independently of the old gap list. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {pairedOraclePositions} from "./successor-oracle-intersection.mjs";
import {inspectProofControl} from "./successor-proof-control.mjs";
import {jvmCorpusClaims} from "./successor-jvm-corpus.mjs";
import {scriptedOracleClaims,scriptedReceiptPins} from "./successor-scripted-oracle-claims.mjs";
import {witObjectLane,witObjectUpload} from "./successor-wit-object-lane.mjs";
import {witObjectReportPositions} from "./successor-wit-object-reports.mjs";
import {pythonOracleClaims} from "./successor-python-oracle.mjs";
import {npmCorpusClaims,successorNpmLane} from "./successor-npm-corpus.mjs";
import {systemCorpusClaims} from "./successor-system-corpus.mjs";
import {scriptedCorpusClaims,scriptedCorpusLane} from "./successor-scripted-corpus.mjs";
import {managedPayloadPositions,managedUnitPositions} from "./successor-managed-field-witnesses.mjs";
import {perlCorpusObservations,perlCorpusReceipts} from "./successor-perl-observations.mjs";
import {successorPerlTariffPositions} from "./successor-perl-tariff.mjs";
import {successorScriptingNullPositions} from "./successor-scripting-null-positions.mjs";
import {successorNugetNullPositions} from "./successor-managed-null-positions.mjs";
import {admittedMavenNullPositions,mavenNullReceiptDigest} from "./successor-managed-null-maven-positions.mjs";
import {phpWasmInventory} from "./successor-php-wasm-observations.mjs";
import {nativePhpInventory} from "./successor-native-php-inventory.mjs";
import {npmSignatureInventory} from "./successor-npm-signature-inventory.mjs";
import {namedExchangePositions,npmExchangePins} from "./successor-npm-exchange-positions.mjs";
import {fieldReceiptPins,inventoryFieldPositions} from "./successor-npm-field-inventory.mjs";
import {checkedReceiptPins,inventoryCheckedPositions} from "./successor-npm-checked-inventory.mjs";
import {recordReceiptPins,inventoryRecordPositions} from "./successor-npm-record-inventory.mjs";
import {directCallParents,directCallSites} from "./successor-direct-call-sites.mjs";
import {parentFinReceipt,resolvedFinPositions} from "./successor-perl-fin-install.mjs";
import {collectionReceiptPins,successorCollectionPositions} from "./successor-collection-receipts.mjs";
import {jvmFieldsDigest,successorJvmFieldKeys} from "./successor-jvm-fields.mjs";
import {checkExchangeParity,exchangeReceiptPins,pinnedExchangeObservation,portableBaseDigest,portableBaseObservation,portableRepairDigest,portableRepairObservation} from "./successor-exchange-observations.mjs";

/**
 * Only observed calls contribute, not adjacent type names, frozen passes, or new package builds alone.
 *
 * @param root0 - Inputs independently checked by the frozen-gap verifier.
 * @param root0.folder - Root containing the original hosted receipt summaries.
 * @param root0.ledger - Reconciled successor ledger with per-receipt digests.
 * @param root0.rows - Complete frozen inventory with earlier evidence references.
 * @param root0.gate - Original gate identifying open cells and refusals.
 * @param root0.covered - Concrete successor positions already attributed by receipt.
 * @param root0.remaining - Include per-cell witnesses and unmatched IDs.
 */
export async function successorMatrixObservations({folder,ledger,rows,gate,covered,remaining})
{
	const required=rows.filter(r=>r.requirement!=="reviewed-exclusion"),byId=new Map(required.map(r=>[r.id,r]));
	assert.equal(byId.size,gate.required);
	const refs=new Map(),refused=new Set(gate.cells.compilerRefusal),oldGaps=new Set(Object.values(gate.cells).flat());
	const add=(id,key)=>{
		assert.ok(byId.has(id)&&!refused.has(id),"Not an installable required position: "+id);
		if(!refs.has(id))refs.set(id,new Set());refs.get(id).add(key);
	};
	for(const [file,ids] of covered)for(const id of ids)add(id,file);
	const read=async(file,digest)=>{
		const raw=await readFile(join(folder,file));assert.equal(sha256(raw),digest,file);return JSON.parse(raw);
	};
	const anchor=async file=>read(file,ledger.sources[file].sha256);
	for(const file of Object.keys(ledger.sources).filter(k=>/^(native-callbacks|wit-sdk)\/.+-hosted\.json$/u.test(k)))
		for(const id of (await anchor(file)).observedPositions)add(id,file);
	const hosts="systems-host-null.json";for(const id of (await anchor(hosts)).observed)add(id,hosts);
	const values=await anchor("native-values/coverage.json");
	for(const [suite,scope] of Object.entries(values.scopes))
	{
		const file="native-values/"+suite+"-hosted.json",r=await read(file,scope.receipt);
		assert.deepEqual([r.product,r.hosted.run,r.suite],[ledger.product,values.run,suite]);
		assert.deepEqual(r.observedPositions,[...new Set(r.rows.flatMap(row=>row.positions))].sort());
		for(const id of r.observedPositions)add(id,file);
	}
	for(const [base,file] of [["","native-oracle-coverage.json"],["component-oracle/","component-oracle/coverage.json"]])
	{
		const summary=await anchor(file),pairs=[];
		for(const route of ["ordinary-source","reviewed-ir"])
		{
			const sets=[];
			for(const lib of ["shop","telemetry"])
			{
				const id=lib+"/"+route,r=await read(base+lib+"-"+route+"-hosted.json",(summary.sources??summary.inputs)[id]);
				assert.deepEqual([r.product,r.hosted.run,r.library??r.lib,r.route],[ledger.product,summary.run,lib,route]);
				sets.push(new Set(r.observedPositions));
			}
			pairs.push(...pairedOraclePositions(...sets,route));
		}
		if(summary.paired)assert.deepEqual(pairs.sort(),summary.paired);else assert.equal(pairs.length,summary.observedPositions);
		for(const id of pairs)add(id,file);
	}
	const originalNative=await anchor("native-oracle-coverage.json"),scriptedOracle={ruby: 0,python311: 0,python312: 0,missing: []};
	const pyFile="python312-oracle-hosted.json",py=await read(pyFile,"7f36f8759ba82a44b0001c2fd863d9bdf0702c31a34a5da35290b7ef9672115b");
	assert.deepEqual([py.scope,py.hosted.run,py.hosted.job,py.hosted.attempt,py.report.product,py.report.verifier],["authenticated-secondary-python-oracle",48927832406,150482540829,1,ledger.product,"2b70aca6bb592ddce5162755d3701372f7cf3727"]);
	assert.equal(sha256(canonicalJson(py.report)),py.original);
	const pyIds=await pythonOracleClaims(py.report);assert.deepEqual(pyIds,py.report.positions);
	for(const route of ["ordinary-source","reviewed-ir"])
	{
		const active=[],original=[],files=[];
		for(const lib of ["shop","telemetry"])
		{
			const id=lib+"-"+route,file="scripted-oracle/"+id+"-hosted.json";files.push(file);
			active.push(await read(file,scriptedReceiptPins[id]));
			original.push(await read(id+"-hosted.json",originalNative.inputs[lib+"/"+route]));
		}
		const claims=scriptedOracleClaims(active,original,route);
		for(const id of claims.ruby)for(const file of files)add(id,file);
		const selected=pyIds.filter(id=>id.split("/")[2]===route);assert.deepEqual(selected,claims.python311);
		for(const id of selected)for(const file of [...files,pyFile])add(id,file);
		scriptedOracle.python312+=selected.length;
		scriptedOracle.ruby+=claims.ruby.length;scriptedOracle.python311+=claims.python311.length;
	}
	const witFile="wit-objects-hosted.json",wit=await read(witFile,"53161fca7896c0ad59c09942189a1d108ca58ae1cff23e685d635654e6e8262a");
	assert.deepEqual([wit.scope,wit.product,wit.verifier,wit.hosted.run,wit.hosted.job,wit.hosted.attempt],["exact-successor-installed-wit-objects",ledger.product,witObjectLane.verifier,witObjectLane.run,witObjectLane.job,1]);
	for(const [key,value] of Object.entries(witObjectUpload))assert.equal(wit.hosted[key],value);
	const witIds=[];
	for(const suite of ["exchange","meters"])
	{
		const s=wit.suites[suite];assert.equal(sha256(canonicalJson(s.client)),s.independent);
		assert.deepEqual(Object.keys(s.archives).sort(),Object.keys(s.author.rows).sort());
		for(const [route,a] of Object.entries(s.archives))assert.deepEqual([a.archive,a.receipt],[s.client.packages[route].archive,s.author.rows[route].receipt]);
		assert.deepEqual(s.positions,await witObjectReportPositions(suite,s.author,s.author,s.client,s.client,"--successor"));witIds.push(...s.positions);
	}
	assert.deepEqual(wit.positions,witIds.sort());for(const id of witIds)add(id,witFile);
	const npmFile="npm-corpus-hosted.json",npm=await read(npmFile,"8282b47c2eff1d3bf537c7742fee95eaf0eef74ce347ad6004428a23646cd2cc");
	assert.deepEqual([npm.scope,npm.product,npm.verifier],["successor-npm-installed-corpus",ledger.product,successorNpmLane.verifier]);
	assert.deepEqual(npm.hosted,npm.documents["npm-direct-corpus"].hosted);
	assert.deepEqual([npm.hosted.artifact.id,npm.hosted.artifact.bytes,npm.hosted.artifact.apiDigest],[16597085438,20607905,"sha256:47f12500a47c49345658b1e039f2088a992245d62e912ff61573e9a11382f218"]);
	assert.deepEqual(npm.positions,npmCorpusClaims(npm));for(const id of npm.positions)add(id,npmFile);
	for(const [suite,[pin]] of Object.entries(fieldReceiptPins))
	{
		const file="npm-"+suite+"-fields-hosted.json";
		for(const id of inventoryFieldPositions(suite,await read(file,pin),npm))add(id,file);
	}
	for(const [suite,[pin]] of Object.entries(checkedReceiptPins))
	{
		const file="npm-"+suite+"-hosted.json";
		for(const id of inventoryCheckedPositions(suite,await read(file,pin),npm))add(id,file);
	}
	for(const [suite,[pin]] of Object.entries(recordReceiptPins))
	{
		const file="npm-"+suite+"-hosted.json";
		for(const id of inventoryRecordPositions(suite,await read(file,pin),npm))add(id,file);
	}
	const jvmFile="jvm-corpus-hosted.json",jvm=await read(jvmFile,"5e24a4b577e366b43c10d340f6e1ac4d85b653fd56222a2b69e8121b37a655df");
	assert.equal(jvm.product,ledger.product);
	assert.deepEqual([jvm.hosted.upload,jvm.hosted.bytes,jvm.hosted.digest],[16595554250,633201073,"sha256:efe39647c256200f35948eb090d2c3379228e2b9a6cf2fb9b790395399d8623e"]);
	assert.deepEqual(jvm.positions,jvmCorpusClaims(jvm));
	for(const id of jvm.positions)add(id,jvmFile);
	const systemCorpora=[
		["rust","cargo-corpus-hosted.json","41a824ab63f9a6b2f1665efabb54b7d438d29a458577b21332a9449c48ecdd6e",16596854171,332989332,"sha256:ae91c884f45f3733925138402369ca66ae9eb97bec34d8404d177e15a182c797"]
		, ["dotnet","nuget-corpus-hosted.json","c9902283928b970b059932f829fdf2d423e07b4e69e77fe193e5b1eca8b879d5",16596824770,317757363,"sha256:0db809991a54a7bbf9fe9dd641d3e952192656ae3f5d0a47fd725d98ac0ea4b9"]
	];
	const parents={"jvm-structured-corpus": jvm};
	for(const [profile,file,digest,id,bytes,zip] of systemCorpora)
	{
		const r=await read(file,digest);assert.deepEqual([r.product,r.hosted.id,r.hosted.bytes,r.hosted.digest],[ledger.product,id,bytes,zip]);
		parents[profile==="dotnet"?"nuget-corpus":"cargo-corpus"]=r;
		assert.deepEqual(r.positions,systemCorpusClaims(profile,r));for(const position of r.positions)add(position,file);
	}
	const payload="managed-payload-fields.json",jvmUnit="jvm-unit-restore.json",netUnit="nuget-unit-restore.json";
	const fields=await read(payload,"63191a2d6439a8be9a22af84439dfae8060021096134fd5fcf07f63051f41b73");
	for(const id of managedPayloadPositions(fields,parents))add(id,payload);
	const ju=await read(jvmUnit,"acffa621dcc6902d9e47d7182082320be4d93104a1b64233a7bea31299fcaa34");
	for(const id of managedUnitPositions(ju,jvm,"jvm"))add(id,jvmUnit);
	const nu=await read(netUnit,"b66090ecfdf1ac18f50816717ab9f75c12cf518d7f590dab4ec11d3ce168c0ae");
	for(const id of managedUnitPositions(nu,parents["nuget-corpus"],"dotnet"))add(id,netUnit);
	const scriptedCorpora=[
		["python","pypi-corpus-hosted.json","c1a3e8c8867849dab3af85a7de238478a13d600a5dada617afa2518646b54e6d",48929744331,150488809134,16597932582,317396947,"sha256:fa9c9495cc3859b6cea4117df54fb76a90fb14657ff32a71a1c4ff775b7ebeb1"]
		, ["ruby","rubygems-corpus-hosted.json","f3a5d39da8356ed4c572c2a2c419f5bc5af79b7437a6e5a90d8687de1c20bf49",48930025283,150489737164,16598442184,309697536,"sha256:c15a3ecda1eaa92e5d5ec1ddf3dc5c2214c4f8642a6dd7984280389bf05275fc"]
	];
	for(const [profile,file,digest,run,job,id,bytes,zip] of scriptedCorpora)
	{
		const r=await read(file,digest);
		assert.deepEqual([r.product,r.hosted.id,r.hosted.bytes,r.hosted.digest],[ledger.product,id,bytes,zip]);
		assert.deepEqual(r.positions,scriptedCorpusClaims(profile,scriptedCorpusLane(profile,run,job),r));
		for(const position of r.positions)add(position,file);
	}
	for(const [suite,[digest]] of Object.entries(perlCorpusReceipts))
	{
		const file=suite+"-hosted.json",r=await read(file,digest);assert.equal(r.candidate,ledger.product);
		for(const id of perlCorpusObservations(suite,r))add(id,file);
	}
	const wasmFile="php-wasm-corpus-hosted.json",wasm=await read(wasmFile,"3dacadf88a3741c6fac713285d66ff9c36e4d5917cf65fe8f9627cae8607f3f2");
	for(const suite of Object.values(wasm.suites))assert.equal(suite.install.product,ledger.product);
	for(const id of phpWasmInventory(wasm))add(id,wasmFile);
	const composerFile="native-php-corpus-hosted.json",composer=await read(composerFile,"6432a6ca60374f5ef5476c80b9f337732c5291f1294dc4aca670e07f421ec036");
	assert.equal(composer.scope,"successor-installed-native-composer-corpus");assert.deepEqual(composer.positions,nativePhpInventory(composer.suites));
	for(const id of composer.positions)add(id,composerFile);
	const sigFile="npm-signatures-hosted.json",sig=await read(sigFile,"1f10e0a4808b33c622a80b6e813966d9eff8c7253939a35468274d397ca1d6f8");
	assert.equal(sig.scope,"successor-installed-npm-signatures");assert.deepEqual(sig.positions,npmSignatureInventory(sig.suites));
	for(const id of sig.positions)add(id,sigFile);
	for(const [suite,[pin]] of Object.entries(npmExchangePins))
	{
		const file="npm-"+suite+"-exchange-hosted.json";
		for(const id of namedExchangePositions(suite,await read(file,pin)))add(id,file);
	}
	const jvmFieldFile="jvm-fields-hosted.json";for(const id of successorJvmFieldKeys(await read(jvmFieldFile,jvmFieldsDigest)))add(id,jvmFieldFile);
	const exchange={};
	for(const [family,pin] of Object.entries(exchangeReceiptPins))
	{
		const file=family+"-exchange-hosted.json";exchange[family]=pinnedExchangeObservation(family,await read(file,pin.digest));
		for(const id of exchange[family].positions)add(id,file);
	}
	if(exchange.managed&&exchange.portable)checkExchangeParity(exchange.managed,exchange.portable);
	const baseFile="portable-exchange-base-hosted.json",base=await read(baseFile,portableBaseDigest);
	for(const id of portableBaseObservation(base))add(id,baseFile);
	const repairFile="portable-fields-hosted.json";
	for(const id of portableRepairObservation(await read(repairFile,portableRepairDigest),base,exchange.managed))add(id,repairFile);
	for(const [host,[pin]] of Object.entries(collectionReceiptPins))
	{
		const file=host+"-collections-hosted.json",r=await read(file,pin);
		for(const id of successorCollectionPositions(host,r))add(id,file);
	}
	const finFile="perl-fin-by-name-hosted.json",resolvedFin=await read(finFile,"056312e4799cbd762aab635cc42bdb3743942e83bb9a7e32a5f27bac3cf0e922");
	const tariffFile="perl-tariff-hosted.json",tariff=await read(tariffFile,"036e6155c2f59ba58259f91349dec6a0762473401c984edfa7f1943d38a3f752");
	assert.deepEqual([tariff.hosted.run,tariff.hosted.job],[48946665337,150543995443]);
	for(const id of successorPerlTariffPositions(tariff))add(id,tariffFile);
	const scriptingFile="scripting-host-null-hosted.json",scripting=await read(scriptingFile,"1240934f7863deb905896dc0122e15720db7180f71d1cb73a2dbde991a7b9476");
	assert.deepEqual([scripting.hosted.run,scripting.hosted.job,scripting.hosted.uploads.ordinary.id,scripting.hosted.uploads.reviewed.id],[48948444665,150549721612,16605224458,16605554126]);
	for(const id of successorScriptingNullPositions(scripting))add(id,scriptingFile);
	const netNullFile="dotnet-host-null-hosted.json",netNull=await read(netNullFile,"f660348311d020a8ef0740e28a4e556f49ae4126500f327f0f084c4e6defad92");
	assert.deepEqual([netNull.hosted.uploads.ordinary.id,netNull.hosted.uploads.reviewed.id],[16606118786,16606054279]);
	assert.deepEqual(netNull.rows.map(x=>[x.route,x.runtimeIdentity]),scripting.rows.map(x=>[x.route,x.runtime]));
	assert.equal(netNull.rows[1].embedded.review,scripting.rows[1].reviewSha);
	for(const id of successorNugetNullPositions(netNull))add(id,netNullFile);
	const mavenNullFile="jvm-host-null-hosted.json",mavenNull=await read(mavenNullFile,mavenNullReceiptDigest);
	for(const id of admittedMavenNullPositions(mavenNull,netNull.rows))add(id,mavenNullFile);
	for(const id of resolvedFinPositions(resolvedFin,await read("perl-fin-replies-hosted.json",parentFinReceipt)))
	{assert.ok(refs.has(id));add(id,finFile);}
	const directFile="direct-callable-sites.json",direct=await read(directFile,"7aa077c3956268007445f72d724a81aff27ce1f8a70e95ac39bc907554b061b0");
	assert.equal(direct.scope,"installed-successor-direct-callable-sites");assert.deepEqual(Object.keys(direct.cases).sort(),Object.keys(directCallParents).sort());
	const ownership=[];
	for(const [key,[pin]] of Object.entries(directCallParents))
	{
		const parent=await read(key+"-hosted.json",pin),r=direct.cases[key];assert.equal(r.product,ledger.product);
		const positions=directCallSites(key,parent,r);assert.deepEqual(r.positions,positions);ownership.push(...positions);
	}
	assert.deepEqual(direct.positions,[...new Set(ownership)].sort());for(const id of direct.positions)add(id,directFile);
	const proofFile="proof-refusal-control-hosted.json",control=await read(proofFile,"cf5b154a06734dcd9d1b300de9a7bdba9543b1e514917f2c4ff556c53be9114a");
	assert.deepEqual([control.scope,control.product,control.hosted.run,control.hosted.attempt],["successor-compiler-control-no-installed-calls",ledger.product,48923188734,1]);
	assert.deepEqual(control.positions,inspectProofControl(control.routes));assert.deepEqual(control.positions,[...refused].sort());
	const inventoryFile="inventory-live-drift.json",inventory=await read(inventoryFile,"384f688cb0e875bef71d6ccf28628fd9fd718f07561ea14b4271a25bc8a7600b");
	assert.deepEqual([inventory.candidate,inventory.mode],[ledger.product,"--live"]);
	const previouslyGreen=required.filter(r=>!oldGaps.has(r.id));assert.equal(previouslyGreen.length,gate.required-gate.unresolved);
	const unmatched=required.filter(r=>!refused.has(r.id)&&!refs.has(r.id)),greenMatched=previouslyGreen.filter(r=>refs.has(r.id)).length;
	const profile={};
	for(const {profile: p,id} of required)
	{
		const t=profile[p]??={required: 0,observedInstalled: 0,compilerOnly: 0,needsInstalledEvidence: 0};
		t.required++;t[refused.has(id)?"compilerOnly":refs.has(id)?"observedInstalled":"needsInstalledEvidence"]++;
	}
	assert.equal(refs.size+refused.size+unmatched.length,byId.size);
	const ids=[...refs].map(([id,files])=>[id,[...files].sort()]).sort(([a],[b])=>a<b?-1:a>b?1:0);
	const compilerControl={file: proofFile,run: control.hosted.run,verifiedPositions: control.positions.length,installedCalls: 0};
	const inventoryStatus={file: inventoryFile,missingTargets: inventory.missing.length,mismatchedPaths: inventory.mismatches.flatMap(m=>m.paths).length,affectedRecords: inventory.affectedRecords.length,allEvidenceBytesVerified: inventory.allEvidenceBytesVerified};
	const result={
		scope: "successor-installed-observation-inventory-not-a-release-verdict"
		, product: ledger.product,baseline: ledger.baseline,required: byId.size
		, observedInstalled: refs.size,compilerOnly: refused.size
		, needsInstalledEvidence: unmatched.length
		, previouslyGreen: previouslyGreen.length
		, previouslyGreenObserved: greenMatched
		, previouslyGreenWithoutMatch: previouslyGreen.length-greenMatched
		, compilerControl,inventory: inventoryStatus,scriptedOracle
		, evidenceIndexSha256: sha256(canonicalJson(ids)),profiles: profile
	};
	if(remaining)return {...result,matched: Object.fromEntries(ids),remaining: unmatched.map(r=>({id: r.id,previousSources: [...new Set(r.candidateSlices.map(s=>s.evidence))].sort()}))};
	return result;
}
