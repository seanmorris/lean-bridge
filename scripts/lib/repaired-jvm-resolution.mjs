/** @file Check that the released POM alone resolves the same deployment as both hosted callers. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,dirname,join} from "node:path";
import {sha256,canonicalJson} from "../../src/capsule/node.mjs";
import {jvmConsumerPom,jvmTools,mavenSettings} from "../../tests/helpers/type-corpus-jvm-tools.mjs";
import {jvmFieldSuites,jvmFixtures,jvmFixtureSpec} from "./candidate-jvm-corpus.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {lockedMavenRecord,mavenFeedRecordSha,mavenFeedSha,readMavenLock,verifyMavenSeedMembers} from "./candidate-jvm-maven-prerequisites.mjs";
import {installUnitMaven} from "./successor-jvm-unit-install.mjs";

const libraries=Object.keys(callbackJvmLibraries);
const coordinates=fixture=>{
	const artifact=["nestedcheckedrecords","owned-checked-records","owned-checked-records-result-only","specialized","directprooferasure","native-fin","dependentfin","optionalparameters","finreplies","structuralsubtypes"].includes(fixture)?fixture:jvmFixtureSpec(fixture)[1],name="org.leanbridge:"+artifact;
	return {artifact,name,pom: jvmConsumerPom({name,version: "1.0.0"}),member: "org/leanbridge/"+artifact+"/1.0.0/"+artifact+"-1.0.0.jar"};
};
/**
 * Require an unambiguous reference for each fixture.
 *
 * @param events - Lines from the original first-attempt job log, without timestamps.
 * @param fields - Select the field package set instead of the original callable corpus.
 */
export const loggedSharedArchives=(events,fields=false)=>{
	assert.equal(events.filter(s=>s==="Verified third-party Maven feed: "+mavenFeedSha+" (460 files, no project packages)").length,1);
	return Object.fromEntries(Object.keys(fields?jvmFieldSuites:jvmFixtures).map(f=>{
		const prefix=f+" second shared original archives ",matches=events.filter(s=>s.startsWith(prefix));
		assert.equal(matches.length,1,f);const hash=matches[0].slice(prefix.length);assert.match(hash,/^[a-f0-9]{64}$/u);return [f,hash];
	}));
};
/**
 * Tie a hosted deployment to the component-only consumer and its two transitive dependencies.
 *
 * @param fixture - Reviewed corpus name.
 * @param jvm - Original downstream report for this profile and route.
 * @param pkg - Receipt-verified package entry.
 * @param jar - Original JAR size and digest.
 * @param pom - Original POM size and digest.
 */
export const checkJvmHostedResolution=(fixture,jvm,pkg,jar,pom)=>{
	const c=coordinates(fixture);
	assert.deepEqual([pkg.name,pkg.version,pkg.role,pkg.runtimeDelivery,pkg.requires],[c.name,"1.0.0","component","embedded",[]]);
	assert.equal(jvm.projectSourceSha256,sha256(c.pom));assert.equal(jvm.settingsSha256,sha256(mavenSettings));
	assert.equal(sha256(canonicalJson(jvm.dependencies)),mavenFeedRecordSha);
	assert.deepEqual(jvm.resolvedDependencies,libraries.map(mavenPath=>({mavenPath,sha256: callbackJvmLibraries[mavenPath]})));
	assert.deepEqual([jvm.archiveSha256,jvm.pomSha256,jvm.deployment["package.jar"]],[jar.sha256,pom.sha256,{bytes: jar.bytes,sha256: jar.sha256}]);
	assert.deepEqual(Object.fromEntries(Object.entries(jvm.deployment).filter(([p])=>p.startsWith("dependencies/"))),
		Object.fromEntries(libraries.map(p=>["dependencies/"+basename(p),jvm.dependencies.files[p]])));
};
/**
 * Reject even one extra classpath entry or a change to the direct dependencies.
 *
 * @param fixture - Reviewed corpus name.
 * @param resolution - Independent stock Maven resolution.
 * @param jar - Verified JAR digest.
 * @param pom - Verified published POM digest.
 */
export const checkRepairedMavenResolution=(fixture,resolution,jar,pom)=>{
	const c=coordinates(fixture);
	assert.deepEqual(resolution,{
		direct: [c.name+":1.0.0"]
		, consumerPom: sha256(c.pom)
		, seedFiles: 460
		, seed: "c6ab7a5e304bf7aa69323cb5efc8aacb64b3c2a99b631bf321bba3e153c49807"
		, installedPom: pom
		, paths: [c.member,...libraries]
		, closure: {[c.member]: jar,...callbackJvmLibraries}
	});
};
/**
 * Stage only authenticated third-party bytes once. Every distinct component gets a new offline Maven project.
 *
 * @param action - Archive visitor receiving the fresh-project installer.
 * @param env - Explicit tool locations and the digest-locked third-party feed.
 */
export const withRepairedMavenInstaller=async(action,env=process.env)=>{
	const record=lockedMavenRecord(await readMavenLock()),tools=await jvmTools(env);
	assert.ok(env.LEAN_BRIDGE_PACKET_MAVEN_FEED,"Set LEAN_BRIDGE_PACKET_MAVEN_FEED to the locked third-party tarball");
	const members=verifyMavenSeedMembers(await readFile(env.LEAN_BRIDGE_PACKET_MAVEN_FEED),record);
	const root=await mkdtemp(join(tmpdir(),"maven-repair-install-")),seed=join(root,"seed");
	try
	{
		for(const [p,b] of members)
		{
			const file=join(seed,p);await mkdir(dirname(file),{recursive: true});await writeFile(file,b,{flag: "wx"});
		}
		members.clear();
		return await action(async(fixture,handoff,jvm,consume)=>{
			const app=await mkdtemp(join(root,"app-"));
			try
			{
				const result=await installUnitMaven({artifact: coordinates(fixture).artifact,project: join(app,"project"),deploy: join(app,"deploy"),seed,tools,handoff,original: jvm,files: record.files});
				checkRepairedMavenResolution(fixture,result,jvm.archiveSha256,jvm.pomSha256);
				if(!consume)return result;
				await rm(join(app,"project"),{recursive: true}); // only the resolved classpath survives
				return await consume({resolution: result,deploy: join(app,"deploy"),tools});
			}
			finally
			{await rm(app,{recursive: true});}
		});
	}
	finally
	{await rm(root,{recursive: true});}
};
