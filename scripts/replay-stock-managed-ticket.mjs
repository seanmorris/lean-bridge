/** @file Rerun the Ticket callers formerly using the build-tool stderr policy on verified release archives. */
import assert from "node:assert/strict";
import {copyFile,cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {brickMathRepository} from "../tests/helpers/brick-math.mjs";
import {runCorpusApplication} from "../tests/helpers/installed-sdk-application.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {exchangeValues} from "./lib/candidate-exchange-placements.mjs";
import {checkTicketTap} from "./lib/stock-ticket-tap.mjs";
import {runStockComposer} from "./lib/repaired-composer-install.mjs";
import {repairedManagedTicketPositions} from "./lib/repaired-managed-ticket-inventory.mjs";

const [mode,output,saved,...extra]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&output&&!extra.length,"Expected historical|repaired NEW_REPORT [ZIP_DIRECTORY]");
const root=fileURLToPath(new URL("../",import.meta.url));
const read=name=>readFile(join(root,"docs/evidence",name+".json"));
const old=await read("successor-c601940/managed-exchange-hosted"),repair=await read("package-repair-f3376a0/managed-exchange");
assert.equal(sha256(repair),"19bc549fc913eb0af6a35d43af7cdb56b980f2e344d6ef71e31204255751c29a");
repairedManagedTicketPositions(old,await read("package-repair-f3376a0/managed-ticket-install-controls"),JSON.parse(repair));
const bytes=mode==="historical"?old:repair,parent=JSON.parse(bytes);
for(const [file,hash] of Object.entries(parent.inputs))
	if(file.startsWith("tests/fixtures/"))assert.equal(sha256(await readFile(join(root,file))),hash,file);

/**
 * Run the PHP observers and field client before and after moving the offline Composer installation.
 *
 * @param route - Authoring route from the pinned product.
 * @param handoff - Verified archive set.
 * @param dir - Empty directory for only the client files and Composer inputs.
 */
async function replayPhp(route,handoff,dir)
{
	const host="php-native",pkg=parent.packed[route].packages[host],caller=parent.callers.php.facts[route][host];
	const field=parent.fields.reports.php.rows[route].facts[host];
	const brick=(await brickMathRepository(dir)).package;
	delete brick.dist;
	await copyFile(join(dir,"brick-math-1.0.0.zip"),join(dir,"brick.zip"));
	await copyFile(join(handoff,pkg.artifacts[0].path),join(dir,"component.zip"));
	const input={
		application: "ticket",name: pkg.name,version: "1.0.0"
		, inner: pkg.manifest,archive: pkg.archive
		, brick,brickSha256: sha256(await readFile(join(dir,"brick.zip")))
	};
	await writeFile(join(dir,"input.json"),canonicalJson(input));
	const clients=["tariff-application.php","tariff-application-observer.php","fields.php"];
	for(const name of clients)
	{
		const folder=name==="fields.php"?"scripts/fixtures/candidate-managed-fields":"tests/fixtures/structured-types";
		await copyFile(join(root,folder,name),join(dir,name));
	}
	const result=await runStockComposer(dir,["component.zip","brick.zip",...clients],process.env.LEAN_BRIDGE_COMPOSER_REPLAY_IMAGE);
	assert.deepEqual(result.direct,{[pkg.name]: "1.0.0"});
	assert.deepEqual(result.resolved,{[pkg.name]: "1.0.0","brick/math": "1.0.0"});
	assert.deepEqual([result.php,result.phpSha256,result.composerSha256],[caller.hostFacts.php,caller.hostFacts.interpreter,field.composer]);
	const {installed,relocated}=result.observations;
	assert.deepEqual(installed,relocated);
	assert.deepEqual(installed.sources,[caller.program,parent.inputs["tests/fixtures/structured-types/tariff-application-observer.php"],field.program]);
	assert.deepEqual([installed.fields,relocated.fields],field.runs);
	const {php,counts,values}=installed.exchange;
	assert.equal(php,result.php);
	assert.deepEqual(exchangeValues(host,{...counts,values}),caller.observations);
	return result;
}

const scratch=await mkdtemp(join(tmpdir(),"stock-ticket-"));
try
{
	const php={},jvm={},routes=["ordinary","reviewed"];
	const handoffs=join(scratch,"releases"),reports=join(scratch,"reports");
	for(const route of routes)
	{
		const {upload: id,bytes: size_in_bytes,digest}=parent.pins[route];
		await withBoundedCandidateArchive({id,size_in_bytes,digest},saved?join(saved,route+".zip"):null,240,async dir=>{
			const {result}=await readVerifiedPackageSetReceipt({receiptPath: join(dir,"package-set-receipt.json")});
			assert.equal(result.receiptSha256,parent.packed[route].receipt);
			await cp(dir,join(handoffs,route),{recursive: true});
			php[route]=await replayPhp(route,dir,await mkdtemp(join(scratch,"composer-")));
			console.log(route,"PHP exchange and fields installed and relocated");
		});
	}
	const env={...process.env,LEAN_BRIDGE_JVM_APPLICATION_FUNCTIONS: "1",LEAN_BRIDGE_JVM_APPLICATION_REPLAY: handoffs,LEAN_BRIDGE_JVM_APPLICATION_OUTPUT: reports};
	for(const key of ["GITHUB_TOKEN","GH_TOKEN","LEAN_BRIDGE_JVM_APPLICATION_C","LEAN_BRIDGE_JVM_APPLICATION_ROUTE","LEAN_BRIDGE_JVM_APPLICATION_KEEP"])delete env[key];
	const {stdout: tap}=await runCorpusApplication(process.execPath,["--test","--test-concurrency=1","--test-reporter=tap","tests/helpers/jvm-function-fields-installed.mjs"],root,env,900000);
	checkTicketTap(tap,"Java and Kotlin clients retain, repack and return functions from installed Maven packages",{
		ordinary: parent.packed.ordinary.receipt
		, reviewed: parent.packed.reviewed.receipt
		, handoffs
	});
	for(const route of routes)
	{
		const data=await readFile(join(reports,route+".json"));
		jvm[route]=sha256(data);
		assert.equal(jvm[route],parent.callers.jvm.reports[route],route+" installed JVM observation changed");
		console.log(route,"Java and Kotlin exchange reports reproduced");
	}
	await writeFile(output,canonicalJson({mode,parent: sha256(bytes),jvm,php}),{flag: "wx"});
}
finally
{await rm(scratch,{recursive: true,force: true});}
