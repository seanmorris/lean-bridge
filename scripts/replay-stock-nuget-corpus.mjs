/** @file Run original C# callers against the authenticated NuGet handoffs, including SDK-free shutdown. */
import assert from "node:assert/strict";
import {cp,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {compileCopiedDotnetModel} from "../src/backends/dotnet/copied-model.mjs";
import {installCopiedConsumer} from "../tests/helpers/copied-fixture-install.mjs";
import {dotnetCallableConsumer} from "../tests/helpers/dotnet-callable-fixture.mjs";
import {checkInstalledDotnetCallables} from "../tests/helpers/dotnet-callable-install.mjs";
import {checkInstalledDotnetCompounds} from "../tests/helpers/dotnet-compound-install.mjs";
import {installDotnetStructuredCallables} from "../tests/helpers/dotnet-structured-callable-install.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkNugetBuild,nugetCallerFacts,nugetFixtures} from "./lib/candidate-nuget-corpus.mjs";
import {verifiedRepairedNugetCases} from "./lib/repaired-system-receipts.mjs";
import {systemLanes} from "./lib/successor-system-corpus.mjs";

const [mode,output,saved,...extra]=process.argv.slice(2);
assert.ok(["historical","repaired"].includes(mode)&&output&&!extra.length,"Expected historical|repaired NEW_REPORT [ORIGINAL_ZIP]");
const bytes=folder=>readFile(new URL("../docs/evidence/"+folder+"/nuget-corpus-hosted.json",import.meta.url));
const earlier=await bytes("successor-c601940"),repair=await bytes("package-repair-f3376a0");
verifiedRepairedNugetCases(repair,earlier);
const raw=mode==="repaired"?repair:earlier;
const parent=JSON.parse(raw),{id,bytes: size,digest}=parent.hosted;
const artifact={id,size_in_bytes: size,digest};

const observations=[];
await withBoundedCandidateArchive(artifact,saved,systemLanes.dotnet.maxMiB,async root=>{
	for(const suite of Object.keys(nugetFixtures))
	{
		const first=join(root,suite,"first"),second=join(root,suite,"second");
		const rows=await checkNugetBuild(first,suite);
		assert.deepEqual(rows,parent.results[suite]);
		assert.deepEqual(await checkNugetBuild(second,suite,first),rows);
		for(const row of rows)
		{
			const from=join(first,row.path),consumer=await mkdtemp(join(tmpdir(),"stock-clr-"));
			try
			{
				const handoff=join(consumer,"handoff");
				await cp(join(from,"handoff"),handoff,{recursive: true});
				const receipt=await readFile(join(handoff,"package-set-receipt.json"));
				assert.equal(sha256(receipt),row.receipt);
				const {packages}=JSON.parse(receipt),options={consumer,handoff,packages,environment: process.env};
				const evidence={profile: "dotnet",sourceRemovedBeforeInstallation: true,relocatedBeforeInstallation: true};
				if(suite==="structured-callables")
				{
					const model=JSON.parse(await readFile(join(from,"model.json")));
					const projection=compileCopiedDotnetModel(model.bindingIr);
					evidence.installation=await installDotnetStructuredCallables({...options,projection});
				}
				else
				{
					const callable=suite==="callables",check=callable?checkInstalledDotnetCallables:checkInstalledDotnetCompounds;
					const fixture=callable?{source: dotnetCallableConsumer,success: "callable-dotnet-ok"}:{
						source: ()=>readFile("tests/fixtures/compound-consumers/dotnet.cs","utf8")
						, success: "compound-dotnet-ok"
					};
					const observed=await installCopiedConsumer({...options,profile: "dotnet",fixture});
					Object.assign(evidence,observed,{installed: await check({...options,checks: observed.checks})});
				}
				const facts=nugetCallerFacts(suite,evidence,row.facts.inner,row.facts.assembly);
				assert.deepEqual(facts,row.facts);
				observations.push({suite,route: row.path,archive: row.archive.sha256,facts});
				console.log(suite,row.path,facts.checks,"checks,",facts.negatives.length,"refusals");
			}
			finally
			{await rm(consumer,{recursive: true,force: true});}
		}
	}
});
assert.equal(observations.length,6);
await writeFile(output,canonicalJson({mode,parent: sha256(raw),observations}),{flag: "wx"});
