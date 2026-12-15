/** @file Read one original Composer upload at a time and bind both public programs to the candidate and the installed bytes. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {singleAttemptJob} from "./lib/candidate-actions-upload.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusApi} from "./lib/candidate-corpus-upload.mjs";
import {checkContainerAuthor} from "./lib/candidate-native-container-author.mjs";
import {phpContainerOrigin as lane,containerUpload,checkContainerOrigin,checkContainerComparison} from "./lib/candidate-native-container-origin.mjs";
import {corpusCandidate} from "./lib/candidate-npm-corpus.mjs";
import {checkPhpBuild} from "./lib/candidate-php-corpus.mjs";
import {phpContainerMembers,phpContainerSuites} from "./lib/candidate-php-container-fields.mjs";

const [checkout,suite,out,saved,...extra]=process.argv.slice(2);
assert.ok(Object.hasOwn(phpContainerSuites,suite)&&out&&!extra.length);
const cwd=await realpath(checkout),output=resolve(out),zip=saved&&await realpath(saved);process.chdir(cwd);
const git=(...args)=>execFileSync("git",args,{cwd}),helper=n=>import(pathToFileURL(join(cwd,"tests/helpers/"+n+".mjs")));
const clean=()=>assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
assert.equal(git("rev-parse","HEAD").toString().trim(),corpusCandidate);clean();
const api=p=>JSON.parse(corpusApi(p)),run=api("runs/"+lane.run),job=singleAttemptJob(api,run);assert.equal(job.id,lane.job);
const listing=api("runs/"+run.id+"/artifacts?per_page=100");assert.equal(listing.total_count,listing.artifacts.length);assert.ok(listing.total_count<=2);
const matches=listing.artifacts.filter(a=>a.name===containerUpload(suite));assert.equal(matches.length,1);
const a=api("artifacts/"+matches[0].id);assert.equal(a.id,matches[0].id);
const log=corpusApi("jobs/"+job.id+"/logs"),events=log.toString().split(/\r?\n/u).filter(l=>/^\d{4}-\d\d-\d\dT[\d:.]+Z /u.test(l)).map(l=>l.slice(l.indexOf("Z ")+2));
checkContainerOrigin(suite,run,job,a,events);
assert.ok(events.some(s=>s.startsWith("Lean (version 4.32.2,")&&s.includes("commit f3b06c705e6c85f5314019d5d3baab0fec5b580c")));
const alias=suite==="php-aliases",fixture=phpContainerSuites[suite][1],source=git("show",corpusCandidate+":tests/fixtures/"+(alias?"alias":"variant")+"-consumers/php.php").toString();
await withBoundedCandidateArchive(a,zip,170,async root=>{
	const read=(...p)=>readFile(join(root,...p)),first=join(root,"first"),raw=await read("comparison.json"),c=JSON.parse(raw),originals={};
	assert.equal(raw.toString(),canonicalJson(c));checkContainerComparison(events,suite,sha256(raw));
	const test=sha256(git("show",corpusCandidate+":tests/"+suite+".test.mjs"));
	assert.deepEqual(c,{candidate: corpusCandidate,verifier: lane.verifier,suite,test,rows: c.rows});
	for(const pass of ["first","second"])
{
		const rows=await checkPhpBuild(join(root,pass),suite,pass==="second"?first:null);assert.deepEqual(rows,c.rows);
		for(const r of rows)
{
			const d=join(root,pass,r.path);assert.equal(await checkContainerAuthor(fixture,r.path,d,git,helper,"php-native"),r.sourceTree);
			const ir=JSON.parse(await readFile(join(d,"model.json"))).bindingIr;
			for(const mode of ["weak","strict"])
{
				const client=source.replace("declare(strict_types=0);","declare(strict_types="+(mode==="strict"?1:0)+");").replace("const PARAMETER_PREFIX = 'arg';","const PARAMETER_PREFIX = '"+(r.path==="reviewed-ir"?"value":"arg")+"';");
				assert.equal(sha256(client),r.facts.sources[mode]);assert.deepEqual(phpContainerMembers(suite,ir,client),r.facts.members);
}
			for(const [h,k] of [[r.facts.host,"php8.3"],[r.facts.tool,"composer"]])assert.equal(events.filter(e=>e===h+"  /usr/bin/"+k).length,1);
}
		originals[pass]={report: sha256(await read(pass,"report.json")),tap: sha256(await read(pass,"run.tap"))};
}
	assert.notEqual(originals.first.report,originals.second.report);clean();
	const b=canonicalJson({...c,schemaVersion: 1,scope: "installed-php-container-field",originals,source: sha256(source),comparison: sha256(raw),log: sha256(log),hosted: {run: run.id,attempt: 1,job: job.id,conclusion: job.conclusion,upload: a.id,digest: a.digest,bytes: a.size_in_bytes}});
	await writeFile(output,b,{flag: "wx"});console.log(suite+" original archive: "+sha256(b));
});
