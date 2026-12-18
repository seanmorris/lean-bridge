/** @file A closed CPAN mirror for the two public components and their actual transitive dependencies. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdir,readFile,writeFile} from "node:fs/promises";
import {dirname,join} from "node:path";
import {gzipSync} from "node:zlib";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {perlWorkerDists} from "./candidate-perl-worker-deps.mjs";
// Module::Build is a configure prerequisite of all three scheduler distributions.
// The 0.4234 tarball's SHA-256 comes from CPAN authors/id/L/LE/LEONT/CHECKSUMS.
export const workerMirrorUpstream={...perlWorkerDists,"Module-Build-0.4234": "66aeac6127418be5e471ead3744648c766bd01482825c5b66652675f2bc86a8f"};
export const requestedWorkers=["LeanBridge::Workshop","LeanBridge::Peer"];
/**
 * Extract the CPAN author from the recorded distribution path.
 *
 * @param dist - CPAN distribution path.
 */
export const workerDistAuthor=dist=>dist==="Module-Build-0.4234"?"L/LE/LEONT":"P/PE/PEVANS";
/**
 * Prepare the local CPAN mirror from the selected release packages and dependencies.
 *
 * @param mirror - Destination directory for the isolated package mirror.
 * @param deps - Third-party package dependencies.
 * @param handoff - Release handoff for the downstream application.
 * @param roles - Package roles to publish to the isolated mirror.
 */
export async function makeWorkerMirror(mirror,deps,handoff,roles)
{
	const entries=[],archives={};
	const add=async(file,author,dist,pin,provides)=>{
		const path=author+"/"+dist+".tar.gz",raw=await readFile(file);assert.equal(sha256(raw),pin,dist);
		const target=join(mirror,"authors/id",path);await mkdir(dirname(target),{recursive: true});await writeFile(target,raw,{flag: "wx"});
		archives[dist]={path,sha256: pin};
		for(const [mod,{version}] of Object.entries(provides))
		{
			assert.match(mod,/^\w+(?:::\w+)*$/u);assert.match(String(version),/^v?[\d._]+$/u);entries.push([mod,String(version),path]);
		}
	};
	for(const [role,p] of Object.entries(roles))
	{
		const dist=p.name+"-"+p.version;assert.equal(p.artifact.path,"archives/"+dist+".tar.gz");
		await add(join(handoff,role+".tar.gz"),"L/LB/LBRIDGE",dist,p.archive,{[p.module]: p});
	}
	for(const [dist,pin] of Object.entries(workerMirrorUpstream))
	{
		const file=join(deps,dist+".tar.gz");assert.equal(sha256(await readFile(file)),pin);
		const meta=JSON.parse(execFileSync("tar",["-xzOf",file,dist+"/META.json"]));
		assert.equal(meta.name+"-"+meta.version,dist);await add(file,workerDistAuthor(dist),dist,pin,meta.provides);
	}
	assert.equal(new Set(entries.map(e=>e[0])).size,entries.length);entries.sort(([a],[b])=>a<b?-1:a>b?1:0);
	const index="File: 02packages.details.txt\nDescription: Offline worker distributions\nLine-Count: "+entries.length+"\n\n"+entries.map(e=>e.join(" ")+"\n").join("");
	await mkdir(join(mirror,"modules"));await writeFile(join(mirror,"modules/02packages.details.txt.gz"),gzipSync(index),{flag: "wx"});
	return {entries,archives,index: sha256(index)};
}
/**
 * Check what the CPAN resolver actually installed for the requested modules.
 *
 * @param output - Installer or client output.
 * @param archives - Release archives indexed by name.
 * @param requested - Modules requested by the application.
 */
export function checkWorkerResolution(output,archives,requested)
{
	assert.deepEqual(requested,requestedWorkers);
	const lines=output.trim().split(/\r?\n/u),dists=Object.keys(archives).sort();
	const success="Successfully installed ",dependency="==> Found dependencies: ";
	const fetched=lines.filter(l=>l.startsWith("Fetching ")).sort(),installed=lines.filter(l=>l.startsWith(success)).map(l=>l.slice(success.length)).sort();
	assert.deepEqual(fetched,dists.map(k=>"Fetching file://<offline-mirror>/authors/id/"+archives[k].path+" ... OK").sort());
	assert.deepEqual(installed,dists);assert.equal(lines.at(-1),dists.length+" distributions installed");
	const dependencies=lines.filter(l=>l.startsWith(dependency)).flatMap(l=>l.slice(dependency.length).split(", "));
	for(const name of ["LeanBridge::Runtime","Future","IO::Async::Loop","Struct::Dumb","Module::Build"])
		assert.ok(dependencies.includes(name),"cpanm did not resolve "+name);
	return {requested,installed,output: sha256(canonicalJson(lines.filter(l=>l.startsWith("Fetching ")||l.startsWith("Successfully installed ")).sort()))};
}
