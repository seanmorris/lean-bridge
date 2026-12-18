/** @file Replay the original weak and strict PHP callers before attributing public positions. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { checkPhpBuild } from "./lib/candidate-php-corpus.mjs";
import { phpPositionFacts } from "./lib/candidate-php-positions.mjs";
import { installedSuiteLanes } from "./lib/candidate-installed-origin.mjs";
import { replayInstalledSuite } from "./lib/candidate-suite-replay.mjs";

await replayInstalledSuite(installedSuiteLanes.php,process.argv.slice(2),checkPhpBuild,async({git,suite,first,rows,events})=>{
	const type=suite==="php-compounds" ? "compound" : suite==="php-callables" ? "callable" : "structured-callable";
	const source=git("show",corpusCandidate+":tests/fixtures/"+type+"-consumers/php.php").toString();
	let positions;
	for(const row of rows)
	{
		const ir=JSON.parse(await readFile(join(first,row.path,"model.json"))).bindingIr;
		for(const mode of ["weak","strict"])
		{
			const caller=source.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict" ? 1 : 0)+");")
				.replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(row.path==="reviewed-ir" ? "value" : "arg")+"';");
			assert.equal(sha256(caller),row.facts.sources[mode]);
			const proof=phpPositionFacts(suite,ir,caller); if(positions) assert.deepEqual(proof,positions); else positions=proof;
		}
		for(const [hash,tool] of [[row.facts.host,"php"],[row.facts.tool,"composer"]])
			assert.equal(events.filter(s=>s===hash+"  /usr/bin/"+tool).length,1);
	}
	return {positions,source: sha256(source)};
});
