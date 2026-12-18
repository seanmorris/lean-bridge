/** @file Record what the downstream project's stock resolver installed, independent of the publisher's package listing. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
const name="tariff-quotes",version="1.0.0",key=name+"/"+version;
/**
 * Read the real offline Maven project, its resolved classpath, and installed POM and JAR.
 *
 * @param project - Maven project after the clean local repository was relocated.
 * @param paths - Relative artifact paths returned by Maven.
 * @param pack - Authenticated package descriptor with original jar and pom digests.
 */
export async function ticketMavenResolution(project,paths,pack)
{
	const pom=await readFile(join(project,"pom.xml"),"utf8"),dep="<dependency><groupId>org.leanbridge</groupId><artifactId>tariff-quotes</artifactId><version>1.0.0</version></dependency>";
	assert.deepEqual(pom.match(/<dependencies>[\s\S]*?<\/dependencies>/gu),["<dependencies>"+dep+"</dependencies>"]);
	const path="org/leanbridge/tariff-quotes/1.0.0/tariff-quotes-1.0.0.jar",files={};
	assert.equal(pack.name,"org.leanbridge:"+name);assert.deepEqual([...paths].sort(),[path,...Object.keys(callbackJvmLibraries)].sort());
	for(const f of paths)files[f]=sha256(await readFile(join(project,"installed",f)));
	const descriptor=sha256(await readFile(join(project,"installed",path.replace(/\.jar$/u,".pom"))));
	assert.deepEqual(files,{[path]: pack.archive,...callbackJvmLibraries});assert.equal(descriptor,pack.artifacts.find(a=>a.path.endsWith(".pom")).sha256);
	return {direct: [pack.name+":"+version],project: sha256(pom),descriptor,files};
}
/**
 * Match NuGet's exact dependency closure and SHA-512 to the actual cached nupkg and archive selected by the release verifier.
 *
 * @param root - Fresh project with the one feed and no fallback package directories.
 * @param pack - Verified NuGet archive.
 */
export async function ticketNugetResolution(root,pack)
{
	assert.equal(pack.name,name);
	const assets=JSON.parse(await readFile(join(root,"obj/project.assets.json")));
	const bytes=await readFile(join(root,"packages",name,version,name+"."+version+".nupkg"));
	const digest=createHash("sha512").update(bytes).digest("base64");assert.equal(sha256(bytes),pack.archive);
	const direct=assets.project.frameworks["net8.0"].dependencies;
	assert.deepEqual(direct,{[name]: {target: "Package",version: "[1.0.0, 1.0.0]"}});
	assert.deepEqual(assets.project.restore.sources,{[join(root,"feed")]: {}});assert.deepEqual(assets.packageFolders,{[join(root,"packages")]: {}});
	assert.deepEqual(Object.keys(assets.libraries),[key]);assert.deepEqual([assets.libraries[key].type,assets.libraries[key].sha512],["package",digest]);
	assert.deepEqual(Object.keys(assets.targets),["net8.0"]);assert.deepEqual(Object.keys(assets.targets["net8.0"]),[key]);
	const selected=assets.targets["net8.0"][key];assert.equal(selected.type,"package");assert.deepEqual(selected.dependencies??{},{});
	return {direct,archive: pack.archive,libraries: {[key]: digest},compile: Object.keys(selected.compile),runtime: Object.keys(selected.runtime)};
}
/**
 * Record only stable facts from the actual application, Composer lock and installed distribution.
 *
 * @param e - Stock Composer install evidence from the two locked installs.
 * @param pack - Verified original component ZIP.
 */
export function ticketComposerResolution(e,pack)
{
	assert.equal(pack.name,"example/"+name);assert.equal(e.archiveSha256,pack.archive);
	assert.ok(e.pluginsDisabled&&e.scriptsDisabled&&e.compilerFree&&e.lockedInstall&&e.offline&&e.emptyCache);
	const direct=e.manifest.require;assert.deepEqual(direct,{[pack.name]: version});
	const summarize=rows=>Object.fromEntries(rows.map(p=>[p.name,p.version]));
	const lock=summarize(e.lock.packages);assert.deepEqual(lock,{[pack.name]: version,"brick/math": "1.0.0"});
	assert.equal(e.lock.packages.length,2);assert.equal(e.installed.packages.length,2);assert.deepEqual(summarize(e.installed.packages),lock);
	return {direct,resolved: lock,archive: pack.archive};
}
