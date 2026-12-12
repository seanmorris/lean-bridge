/** @file Independently check both native Composer builds and the weak and strict public callers. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {sha256} from "../src/capsule/node.mjs";
import {checkPhpBuild} from "./lib/candidate-php-corpus.mjs";
import {checkContainerAuthor} from "./lib/candidate-native-container-author.mjs";
import {replayInstalledSuite} from "./lib/candidate-suite-replay.mjs";
import {nativePhpCorpusLane,nativePhpCorpusPositions} from "./lib/successor-native-php-corpus.mjs";
import {nativePhpInstallGraph} from "./lib/successor-native-php-install.mjs";
import {composerInputs} from "./lib/repaired-composer-inputs.mjs";
import {reinstallComposer} from "./lib/repaired-composer-install.mjs";
import {compareComposerDeliveries} from "./lib/repaired-composer-deliveries.mjs";

const args=process.argv.slice(2),repair=args.at(-1)==="--repair";if(repair)args.pop();
const [run,job,checkout,suite,out,...saved]=args,lane=nativePhpCorpusLane(suite,Number(run),Number(job),repair);
await replayInstalledSuite(lane,[checkout,suite,out,...saved],checkPhpBuild,async({cwd,git,first,second,rows,events})=>{
	const helper=n=>import(pathToFileURL(join(cwd,"tests/helpers",n+".mjs"))),slug=suite.slice(4);
	const type={collections: "collection",aliases: "alias",variants: "variant",callables: "callable",compounds: "compound","structured-callables": "structured-callable"}[slug];
	const source=git("show",lane.artifactProduct+":tests/fixtures/"+type+"-consumers/php.php").toString(),claims={};
	const collection=slug==="collections"?await helper("php-collection-fixture"):null;
	const starts=events.filter(e=>e===suite+" first started"||e===suite+" second started"||e.startsWith(suite+" checked: "));
	assert.deepEqual(starts.slice(0,2),[suite+" first started",suite+" second started"]);assert.equal(starts.length,3);
	assert.ok(events.includes("glibc 2.39"));
	const installs={},zipSums={},fresh={},inputs=repair?await composerInputs(cwd,slug):null;
	if(repair)assert.deepEqual(events.filter(e=>e===suite+" repaired inputs "+inputs.identity).length,1);
	for(const row of rows)
	{
		const zip=await readFile(join(first,row.path,"handoff",row.archive.path));assert.equal(sha256(zip),row.archive.sha256);
		zipSums[row.path]=createHash("sha1").update(zip).digest("hex");
	}
	for(const base of [first,second])
	{
		const report=JSON.parse(await readFile(join(base,"report.json")));
		for(const row of rows)
		{
			const route=row.path,dir=join(base,route);
			const found=report.reports.filter(x=>x.path===route);assert.equal(found.length,1);
			const [original]=found,[pkg]=original.packages;assert.deepEqual(pkg.artifacts,[row.archive]);
			const runtime=(slug==="structured-callables"?original.installation:original).php;
			const install=nativePhpInstallGraph(pkg,runtime,zipSums[route]);
			if(base===first)installs[route]=install;else assert.deepEqual(install,installs[route]);
			if(repair && base===first)fresh[route]=await reinstallComposer(row,join(dir,"handoff",row.archive.path),inputs.clients[route],runtime);
			if(["aliases","variants"].includes(slug))assert.equal(await checkContainerAuthor(slug,route,dir,git,helper,"php-native",lane.artifactProduct),row.sourceTree);
			const ir=JSON.parse(await readFile(join(dir,"model.json"))).bindingIr;
			for(const mode of ["weak","strict"])
			{
				const caller=collection?collection.phpCollectionConsumer(mode,route):source.replace("declare(strict_types=0);","declare(strict_types="+Number(mode==="strict")+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(route==="reviewed-ir"?"value":"arg")+"';");
				assert.equal(sha256(caller),row.facts.sources[mode]);
				const ids=nativePhpCorpusPositions(suite,ir,caller,row);
				if(claims[route])assert.deepEqual(claims[route],ids);else claims[route]=ids;
			}
			for(const [digest,bin] of [[row.facts.host,"php"],[row.facts.tool,"composer"]])assert.equal(events.filter(e=>e===digest+"  /usr/bin/"+bin).length,1);
		}
	}
	const result={source: sha256(source),installs,positions: Object.values(claims).flat().sort()};if(!repair)return result;
	const prior=await readFile(new URL("../docs/evidence/successor-c601940/native-php-corpus-hosted.json",import.meta.url));
	return {...result,fresh,inputs: inputs.identity,deliveries: compareComposerDeliveries(prior,slug,{...result,fresh,rows,candidate: lane.artifactProduct})};
});
