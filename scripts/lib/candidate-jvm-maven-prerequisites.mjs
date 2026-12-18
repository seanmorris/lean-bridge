/** @file Reconstitute the original third-party Maven feed without supplying a component from another build. */
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {constants} from "node:fs";
import {copyFile,readFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {createDeterministicTarGzFromFiles} from "../../src/release/deterministic-archive.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {readOwnedPerlCallbackVariantTar as openTar} from "../../tests/helpers/owned-perl-callback-result-variant-archives.mjs";

// Both routes and both clean builds in run 48254946272 used this identical feed.
export const mavenFeedSha="66788d0f1faf47d380bd560d6997304ef791bbfbcee8a7a2fbebd8c38f9c624e";
export const mavenFeedRecordSha="9d10f387361e0e410599284997dab1bfef02b74be864a90edab0f2d825856d19";
const feedName="maven-plugin-closure.tar.gz";
/**
 * Load the pinned Maven dependency lock.
 */
export const readMavenLock=()=>readFile(new URL("../../tests/fixtures/candidate-jvm-packets/maven-dependencies.tsv",import.meta.url),"utf8");
/**
 * Select the canonical Maven lock record.
 *
 * @param lock - Cargo lockfile from the installed application.
 */
export function lockedMavenRecord(lock)
{
	const files={};for(const line of lock.trimEnd().split("\n"))
	{
		const [hash,size,path,...extra]=line.split("\t");assert.deepEqual(extra,[]);
		assert.match(hash,/^[a-f0-9]{64}$/u);assert.match(size,/^[1-9]\d*$/u);
		assert.match(path,/^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)+[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:jar|pom)(?:\.sha1)?$/u);
		assert.ok(!Object.hasOwn(files,path)&&!path.startsWith("org/leanbridge/")&&!path.includes("SNAPSHOT"));
		files[path]={sha256: hash,bytes: Number(size)};
	}
	const record={archive: feedName,sha256: mavenFeedSha,files};
	assert.equal(sha256(canonicalJson(record)),mavenFeedRecordSha);assert.equal(Object.keys(files).length,460);
	for(const [p,h] of Object.entries(callbackJvmLibraries))assert.equal(files[p].sha256,h);
	return record;
}
/**
 * Check a Maven file against its locked identity.
 *
 * @param p - Path of the locked file.
 * @param v - Expected file metadata.
 * @param b - Bytes of the file under inspection.
 */
function checkFile(p,v,b){assert.equal(b.length,v.bytes,p);assert.equal(sha256(b),v.sha256,p);return b;}
/**
 * Validate the whole compressed archive before opening it and every allowed member before staging the seed.
 *
 * @param bytes - Bytes of the authenticated archive.
 * @param record - Authenticated release or dependency record.
 */
export function verifyMavenSeedMembers(bytes,record)
{
	assert.equal(sha256(bytes),record.sha256);
	const members=openTar(bytes,"repository");assert.deepEqual([...members.keys()].sort(),Object.keys(record.files).sort());
	for(const [p,b] of members)
	{assert.ok(!p.startsWith("org/leanbridge/"));checkFile(p,record.files[p],b);}
	return members;
}
/**
 * Construct an offline Maven feed from verified dependency files.
 *
 * @param record - Authenticated release or dependency record.
 * @param receive - Fetch the requested locked file.
 * @param workers - Maximum concurrent dependency downloads.
 */
export async function buildLockedMavenFeed(record,receive,workers=2)
{
	assert.equal(sha256(canonicalJson(record)),mavenFeedRecordSha);assert.ok(Number.isSafeInteger(workers)&&workers>0&&workers<=4);
	const files=[],entries=Object.entries(record.files).filter(([p])=>!p.endsWith(".sha1"));let at=0;
	/**
	 * Fetch and verify queued Maven dependencies until no entries remain.
	 */
	async function worker()
	{
		while(at<entries.length)
		{
			const [p,v]=entries[at++],b=checkFile(p,v,await receive(p,v)),side=p+".sha1",sv=record.files[side];
			const hex=Buffer.from(createHash("sha1").update(b).digest("hex"));
			const sb=hex.length===sv.bytes&&sha256(hex)===sv.sha256?hex:checkFile(side,sv,await receive(side,sv));
			for(const [path,bytes] of [[p,b],[side,sb]])files.push({path: "repository/"+path,mode: 0o644,bytes});
		}
	}
	await Promise.all(Array.from({length: workers},worker));assert.equal(files.length,460);
	const archive=createDeterministicTarGzFromFiles({files,sourceDateEpoch: 1});assert.equal(sha256(archive),mavenFeedSha);
	return archive;
}
/**
 * Replace only the online author bootstrap. The candidate still installs its new JAR and POM with offline Maven.
 *
 * @param options - Location and identity of the package to resolve.
 * @param options.handoff - Release handoff for the downstream application.
 * @param options.pkg - Package record from the release receipt.
 * @param seed - Seed repository used to resolve Maven tooling.
 */
export async function provideLockedMavenDependencies({handoff,pkg},seed=process.env.LEAN_BRIDGE_PACKET_MAVEN_FEED)
{
	const record=lockedMavenRecord(await readMavenLock());assert.ok(seed,"No verified third-party Maven feed");
	assert.ok(["aliases","variants","collections","callables","structured","compounds"].map(s=>"org.leanbridge:"+s).includes(pkg.name));
	for(const ext of ["jar","pom"])
	{
		const item=pkg.artifacts.filter(a=>a.path.endsWith("."+ext));assert.equal(item.length,1);
		assert.equal(item[0].path,"archives/"+pkg.name.split(":")[1]+"-1.0.0."+ext);
		checkFile(item[0].path,item[0],await readFile(join(handoff,item[0].path)));
	}
	const dest=join(handoff,record.archive);await copyFile(seed,dest,constants.COPYFILE_EXCL);assert.equal(sha256(await readFile(dest)),record.sha256);
	return record;
}
