/** @file Build and relocate ordinary Wasmtime value SDKs from both public author routes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {access,copyFile,mkdir,mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {specializationFixture,specializationSelection} from "./lib/candidate-specialization.mjs";
import {configureDirectFin} from "./lib/candidate-direct-fin.mjs";
import {prepareWitFinAuthor,witFinSettings,witFinTrees} from "./lib/candidate-wit-direct-fin.mjs";
import {finPrograms,finReview,finWitPositions,inspectWitFin} from "./lib/successor-wit-fin.mjs";
import {stockFinWitTrial,stockWitClientTrial} from "./lib/successor-wit-fin-trial.mjs";
import {witContainerFields} from "./lib/successor-wit-container-fields.mjs";
import {directSubtypeWitSuite} from "./lib/successor-wit-direct-subtype.mjs";
import {finFieldWitSuite} from "./lib/successor-wit-fin-field.mjs";
import {witCheckedCallbackSuite} from "./lib/successor-wit-checked-callbacks.mjs";
import {witFinRepliesSuite} from "./lib/successor-wit-fin-replies.mjs";
import {witRecursiveFieldSuite} from "./lib/successor-wit-recursive-field.mjs";
import {liveProduct as product,liveHarness as harness} from "./lib/successor-dependent-sdks.mjs";
import {checkWitSpecialTrial,inspectWitSpecialPackage,witSpecialCaller,witSpecialConfig,witSpecialLean,witSpecialOutput,witSpecialPositions,witSpecialStem,witSpecialTrees} from "./lib/successor-wit-specializations.mjs";

const scalarOrField={"values-wit-subtype": directSubtypeWitSuite,"values-wit-fin-field": finFieldWitSuite,"values-wit-subtype-callback": witCheckedCallbackSuite("subtype"),"values-wit-fin-callback": witCheckedCallbackSuite("fin"),"values-wit-fin-reply": witFinRepliesSuite,"values-wit-recursive-field": witRecursiveFieldSuite};
const [checkout,kit,destination,suite="specialized-wit",...extra]=process.argv.slice(2);assert.ok(destination&&!extra.length&&["specialized-wit","fixed-fin-wit","fields-wit-aliases","fields-wit-lists","fields-wit-variants",...Object.keys(scalarOrField)].includes(suite));
const stock=scalarOrField[suite]??(suite.startsWith("fields-wit-")?witContainerFields(suite.slice("fields-wit-".length)):null),fin=suite==="fixed-fin-wit";
const label=stock?.label??(fin?"Fixed Fin WIT":"Specialized WIT"),trees=stock?.trees??(fin?witFinTrees:witSpecialTrees);
const p=await realpath(checkout),h=await realpath(kit),preflight=destination==="--preflight",out=resolve(destination);process.chdir(p);
const git=(dir,...args)=>execFileSync("git",["-C",dir,...args]),head=dir=>git(dir,"rev-parse","HEAD").toString().trim();
const verifier=head(fileURLToPath(new URL("..",import.meta.url))),load=(dir,f)=>import(pathToFileURL(join(dir,f))),profile="wit-wasi";
const clean=()=>{for(const [dir,id] of [[p,product],[h,harness]])
{assert.equal(head(dir),id);assert.equal(git(dir,"status","--porcelain","--untracked-files=no").length,0);}};
clean();for(const f of ["src","schema","config","package.json","package-lock.json","tests/fixtures","tests/helpers/native-specialization-install.mjs","tests/helpers/reviewed-native-specialization-fixture.mjs","tests/helpers/package-set.mjs"])assert.deepEqual(git(p,"rev-parse","HEAD:"+f),git(h,"rev-parse","HEAD:"+f));
const {buildCanonicalProject}=await load(p,"src/build/canonical-build.mjs"),{inspectLeanProject}=await load(p,"src/analyze/lean-project.mjs");
const {retainPackageSetEvidence}=await load(p,"tests/helpers/package-set.mjs"),{installSpecializationConsumer,nativeSpecializationEnvironment}=await load(h,"tests/helpers/native-specialization-install.mjs"),{moveCopiedClient}=await load(h,"tests/helpers/copied-native-loader.mjs");
const caller="tests/fixtures/specialization-consumers/wit-wasi.c",read=p0=>git(p,"show","HEAD:"+p0);
const fixedPrograms=fin?await finPrograms(read):null;
if(!fin&&!stock)
{assert.equal(sha256(read(caller)),witSpecialCaller);assert.deepEqual(await readFile(caller),read(caller));assert.equal(sha256(read(specializationFixture+"/Specialized.lean")),witSpecialLean);}
const {pkgConfigArguments: pkgFlags}=await load(h,"tests/helpers/pkg-config-arguments.mjs"),{runCopied: run}=await load(h,"tests/helpers/copied-fixture-install.mjs");
const env=nativeSpecializationEnvironment([profile]),rows=[],save=(f,value)=>writeFile(f,canonicalJson(value),{flag: "wx"});
if(!preflight)await mkdir(out);
for(const route of Object.keys(trees))
{
	const trials=[],programs=stock?await stock.programs(route):fixedPrograms;let first;
	for(const pass of preflight?["preflight"]:["first","second"])
	{
		const author=await mkdtemp(join(tmpdir(),"wit-special-author-")),project=join(author,"project"),release=join(author,"release"),dir=join(out,route,pass),handoff=join(dir,"handoff");
		let pkg;
		try
		{
			if(stock)await stock.prepare(p,project,route,save);
			else if(fin)
			{await configureDirectFin(p,project,route,finReview(),witFinSettings);await prepareWitFinAuthor(project);}
			else
			{
				const selection=specializationSelection(route);await mkdir(project);
				for(const f of ["Specialized.lean","lakefile.toml","lean-toolchain","package.json"])await writeFile(join(project,f),read(specializationFixture+"/"+f),{flag: "wx"});
				await save(join(project,"lean-bridge.exports.json"),witSpecialConfig(route));if(selection.reviewed)await save(join(project,"api.binding-ir.json"),selection.expected);
			}
			assert.equal((await inspectLeanProject(project)).sourceTreeSha256,trees[route]);if(preflight)continue;
			console.log(label,route,pass,"started",sha256(author));
			await buildCanonicalProject({projectRoot: project,outputRoot: release,targets: [profile],environment: env,cache: {policy: "off",directory: null}}).catch(e=>{e.message+=": "+JSON.stringify(e.details);throw e;});
			await mkdir(dir,{recursive: true});const retained=await retainPackageSetEvidence(release,handoff);[pkg]=retained.receipt.packages;
			await copyFile(join(release,"native/component/model.json"),join(dir,"model.json"));
		}
		finally
		{await rm(author,{recursive: true});}
		await assert.rejects(access(author),{code: "ENOENT"});
		const row=await (stock?.inspect??(fin?inspectWitFin:inspectWitSpecialPackage))(dir,route);
		if(pass==="first")first=row;else assert.deepEqual(row,first,"Independent SDK archives, compiler records or release receipts differed");
		const consumer=await mkdtemp(join(tmpdir(),"wit-special-client-"));
		try
		{
			let trial;
			if(programs)
			{
				const options={root: consumer,archive: join(handoff,row.archive.path),row,programs,run,pkgFlags,wasm: env.LEAN_BRIDGE_WASM_TOOLS,author: sha256(author)};
				trial=stock?await stockWitClientTrial(options,stock):await stockFinWitTrial(options);
			}
			else
			{
				const root=join(consumer,profile),o=await installSpecializationConsumer({profile,consumer,handoff,packages: [pkg],environment: env});
				assert.deepEqual([o.checks,o.consumerSha256,o.command,o.offlineInstall,o.compilerFreePath],[2021,witSpecialCaller,join(root,"bin/consumer"),true,true]);
				const binary=sha256(await readFile(o.command)),stages=await moveCopiedClient(root,root+"-relocated",witSpecialStem,witSpecialOutput);
				trial={author: sha256(author),consumer: sha256(consumer),caller: o.consumerSha256,checks: o.checks,binary,stages};checkWitSpecialTrial(trial,row.providers);
			}
			await save(join(dir,"trial.json"),trial);trials.push(trial);console.log(label,route,pass,"verified",sha256(canonicalJson({row,trial})));
		}
		finally
		{await rm(consumer,{recursive: true});}
		if(pass==="second")await rm(join(handoff,row.archive.path));clean();
	}
	if(!preflight)rows.push({...first,trials});
}
if(preflight)console.log(label,"both author identities and original caller sources verified");
else
{
	(stock?.positions??(fin?finWitPositions:witSpecialPositions))(rows);const comparison={product,harness,verifier,rows};await save(join(out,"comparison.json"),comparison);console.log(label+" paired",sha256(canonicalJson(comparison)));
}
