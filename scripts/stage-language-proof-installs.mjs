/** @file Preserve the authenticated handoffs, third-party Cargo dependencies and exact callers, not build trees. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {cp,mkdir,mkdtemp,readFile,readdir,rename,rm,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkPackagedProofPythonFloors,pythonProofProbeSha256} from "./lib/candidate-proof-python.mjs";
import {languageProofClients,inspectLanguageProofRoute,languageProofTest} from "./lib/language-proof-acceptance.mjs";
import {languageProofOrigin,languageProofVerifier} from "./lib/installed-language-proof-origin.mjs";
const [product,profile,dest,saved,...extra]=process.argv.slice(2);assert.ok(Object.hasOwn(languageProofClients,profile)&&dest&&!extra.length);
const {artifact,events,hosted}=languageProofOrigin(product,profile),out=resolve(dest),scratch=await mkdtemp(join(dirname(out),".language-proof-stage-"));
try
{
	await withBoundedCandidateArchive(artifact,saved&&resolve(saved),320,async root=>{
		assert.deepEqual((await readdir(root)).sort(),["comparison.json","ordinary","reviewed"]);
		const raw=await readFile(join(root,"comparison.json")),record=JSON.parse(raw),rows=[],messages=[];
		for(const [i,route] of ["ordinary","reviewed"].entries())
{
			const folder=join(root,route),files=join(folder,"records"),target=join(scratch,route);
			assert.deepEqual((await readdir(folder)).sort(),["captures","records","run.tap"]);
			const row=await inspectLanguageProofRoute(folder,profile,route,product);
			if(profile==="python")
{
				const floors=record.rows[i].floors,[wheel]=row.builds[0].archives;
				const inner=execFileSync("unzip",["-p",join(files,"handoff",wheel.path),"lean_directprooferasure/lean_bridge/package-receipt.json"]);
				checkPackagedProofPythonFloors(floors.rows,route,sha256(inner));
				assert.deepEqual(floors,{rows: floors.rows,archive: wheel.path,archiveSha256: wheel.sha256,caller: row.caller,probe: pythonProofProbeSha256});
				assert.deepEqual(floors.rows.map(v=>v.version),["3.11.18","3.12.16"]);row.floors=floors;
}
			rows.push(row);messages.push("Language proof "+profile+" "+route+" started "+languageProofTest,"Language proof "+profile+" "+route+" verified "+sha256(canonicalJson(row)));
			await mkdir(target);
			for(const path of ["report.json","handoff",profile,...profile==="rust"?["dependencies"]:[]])await cp(join(files,path),join(target,path),{recursive: true,errorOnExist: true,force: false});
}
		assert.equal(new Set(rows.flatMap(r=>r.builds.flatMap(b=>[b.author,b.output]))).size,8);
		assert.equal(raw.toString(),canonicalJson({product,verifier: languageProofVerifier,profile,test: languageProofTest,rows}));
		const comparison=sha256(raw);messages.push("Language proof "+profile+" paired "+comparison);assert.deepEqual(events,messages);
		await writeFile(join(scratch,"producer.json"),canonicalJson({...record,hosted,comparison}),{flag: "wx"});
	});await mkdir(out);await rename(scratch,out);
}finally
{await rm(scratch,{recursive: true,force: true});}
console.log("Authenticated",product,profile,"upload",hosted.upload);
