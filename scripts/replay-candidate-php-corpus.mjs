/** @file Independently reproduce one PHP suite's two builds, installed checks and public-position mapping. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile,realpath,writeFile } from "node:fs/promises";
import { join,resolve } from "node:path";
import { canonicalJson,sha256 } from "../src/capsule/node.mjs";
import { corpusCandidate } from "./lib/candidate-npm-corpus.mjs";
import { corpusApi } from "./lib/candidate-corpus-upload.mjs";
import { withBoundedCandidateArchive } from "./lib/candidate-bounded-archive.mjs";
import { checkPhpBuild,phpSuites } from "./lib/candidate-php-corpus.mjs";
import { checkPhpOrigin,phpOrigin } from "./lib/candidate-php-origin.mjs";
import { phpPositionFacts } from "./lib/candidate-php-positions.mjs";

const [checkout,suite,out,saved,...extra]=process.argv.slice(2); assert.ok(Object.hasOwn(phpSuites,suite) && out && !extra.length);
const cwd=await realpath(checkout),output=resolve(out),previous=saved && await realpath(saved),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate); clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+phpOrigin.run),job=api("jobs/"+phpOrigin.job);
assert.equal(run.status,"completed","Wait for terminal Actions evidence");
const list=api("runs/"+run.id+"/artifacts?per_page=100"); assert.equal(list.artifacts.length,list.total_count); assert.ok(list.total_count<=3);
const matching=list.artifacts.filter(a=>a.name==="candidate-"+suite+"-"+corpusCandidate+"-"+phpOrigin.verifier); assert.equal(matching.length,1);
const a=api("artifacts/"+matching[0].id); assert.equal(a.id,matching[0].id); checkPhpOrigin(suite,run,job,a);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(s=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(s)).map(s=>s.slice(s.indexOf("Z ")+2));
assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,") && s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
const type=suite==="php-compounds" ? "compound" : suite==="php-callables" ? "callable" : "structured-callable";
const source=git("show",corpusCandidate+":tests/fixtures/"+type+"-consumers/php.php").toString();
await withBoundedCandidateArchive(a,previous,180,async root=>{
	const raw=await readFile(join(root,"comparison.json")),c=JSON.parse(raw),first=join(root,"first");
	const label=suite+" checked: ";assert.deepEqual(events.filter(e=>e.startsWith(label)),[label+sha256(raw)]);
	assert.deepEqual(Object.keys(c).sort(),["candidate","rows","suite","test","verifier"]);
	assert.deepEqual([c.candidate,c.verifier,c.suite,c.test],[corpusCandidate,phpOrigin.verifier,suite,sha256(git("show",corpusCandidate+":tests/"+suite+".test.mjs"))]);
	const originals={}; for(const pass of ["first","second"])
	{
		const dir=join(root,pass);assert.deepEqual(await checkPhpBuild(dir,suite,pass==="second" ? first : null),c.rows);
		originals[pass]={report: sha256(await readFile(join(dir,"report.json"))),tap: sha256(await readFile(join(dir,"run.tap")))};
	}
	let positions;
	for(const row of c.rows)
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
	clean(); const compact=canonicalJson({
		schemaVersion: 1
		, scope: "installed-native-php-corpus"
		, candidate: corpusCandidate
		, ...phpOrigin
		, suite
		, originals
		, rows: c.rows
		, positions
		, test: c.test
		, source: sha256(source)
		, comparison: sha256(raw)
		, log: sha256(log)
		, hosted: {upload: a.id,digest: a.digest,bytes: a.size_in_bytes,attempt: run.run_attempt,conclusion: job.conclusion}
	});
	await writeFile(output,compact,{flag: "wx"}); console.log(suite+" archive: "+sha256(compact));
});
