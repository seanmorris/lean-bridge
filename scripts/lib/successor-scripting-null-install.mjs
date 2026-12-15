/** @file Resolve only the public HostNull component in a closed, one-archive Python or Ruby feed. */
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {basename,dirname,join} from "node:path";
import {pathToFileURL} from "node:url";

const name="host-null-demo-api",version="1.0.0";
const files={python: "host_null_demo_api-1.0.0-py3-none-manylinux_2_38_x86_64.whl",ruby: "host-null-demo-api-1.0.0-x86_64-linux.gem"};
/**
 * Verify that pip selected the sole supplied wheel from a named requirement, not an archive argument.
 *
 * @param report - Installation report emitted by pip.
 * @param archive - Sole wheel in the closed feed.
 * @param digest - Expected package-set archive digest.
 */
export function namedNullWheelReport(report,archive,digest)
{
	return namedReleaseWheelReport(name,report,archive,digest);
}
/**
 * Check the pip installation report against the named release wheel.
 *
 * @param component - Published component package.
 * @param report - Recorded installation results.
 * @param archive - Local wheel archive path.
 * @param digest - Expected digest of the wheel.
 */
export function namedReleaseWheelReport(component,report,archive,digest)
{
	assert.match(component,/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
	const wheel=component.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl";
	assert.equal(report.version,"1");assert.match(report.pip_version,/^\d+\.\d+/u);
	assert.equal(report.install.length,1);const [s]=report.install;assert.match(digest,/^[0-9a-f]{64}$/u);
	assert.deepEqual([s.requested,s.is_direct,s.is_yanked],[true,false,false]);
	assert.deepEqual([s.metadata.name.replace(/[-_.]+/gu,"-").toLowerCase(),s.metadata.version,s.metadata.requires_dist??[]],[component,version,[]]);
	assert.equal(basename(archive),wheel);
	assert.deepEqual([s.download_info.url,s.download_info.archive_info.hashes],[pathToFileURL(archive).href,{sha256: digest}]);
	const observation={...s,download_info: {...s.download_info,url: pathToFileURL("/wheelhouse/"+wheel).href}};
	return {requested: [component+"=="+version],selected: component,version,file: wheel,archive: digest,manager: "pip",toolVersion: report.pip_version,report: {...report,install: [observation]}};
}
/**
 * Run stock pip with dependency resolution enabled, restricted to the original wheelhouse.
 *
 * @param input - Authenticated wheelhouse, empty venv and its isolated pip runner.
 */
export async function installNamedNullWheel(input)
{
	return installNamedReleaseWheel(name,input);
}
/**
 * Install a named component wheel from the local feed.
 *
 * @param component - Published component package.
 * @param input - Wheel path, digest, consumer root and pip runner.
 */
export async function installNamedReleaseWheel(component,input)
{
	const {archive,archiveSha256,root,runPip}=input,feed=dirname(archive),report=join(root,"pip-install.json");
	assert.match(component,/^[a-z0-9]+(?:-[a-z0-9]+)*$/u);
	assert.deepEqual(await readdir(feed),[component.replaceAll("-","_")+"-1.0.0-py3-none-manylinux_2_38_x86_64.whl"]);
	await runPip(["--disable-pip-version-check","install","--no-index","--find-links",feed,"--no-cache-dir","--no-compile","--only-binary=:all:","--report",report,component+"=="+version]);
	return namedReleaseWheelReport(component,JSON.parse(await readFile(report)),archive,archiveSha256);
}
/**
 * Resolve by gem name and verify the installed specification came from the original native gem.
 *
 * @param input - Single authenticated gem, empty gem home, and selected stock RubyGems CLI.
 */
export async function installNamedNullGem(input)
{
	return installNamedReleaseGem(name,input);
}
/**
 * Use normal RubyGems resolution in a directory containing only the authenticated component.
 *
 * @param component - Public name from the independently selected release.
 * @param input - One-archive feed, fresh gem home and isolated RubyGems command.
 */
export async function installNamedReleaseGem(component,input)
{
	assert.match(component,/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/u);
	const file=component+"-"+version+"-x86_64-linux.gem",{archive,archiveSha256,gems,runGem}=input,feed=dirname(archive);
	assert.equal(basename(archive),file);assert.deepEqual(await readdir(feed),[file]);
	const args=["install","--norc","--local","--no-document","--install-dir",gems,"--version",version,component];
	const {stdout,stderr}=await runGem(args,feed);assert.equal(stderr,"");const full=file.slice(0,-4);
	assert.deepEqual(stdout.trim().split(/\r?\n/u),["Successfully installed "+full,"1 gem installed"]);
	const specs=(await readdir(join(gems,"specifications"))).sort();
	assert.deepEqual(specs,[...(input.priorSpecs??[]),full+".gemspec"].sort());
	const v=await runGem(["--version"],feed);assert.match(v.stdout.trim(),/^\d+\.\d+\.\d+$/u);assert.equal(v.stderr,"");
	return {requested: [component+"="+version],selected: component,version,file,archive: archiveSha256,manager: "gem",toolVersion: v.stdout.trim(),stdout,specs};
}
/**
 * Bind the recorded stock selection to the package-set archive.
 *
 * @param host - Independently selected package ecosystem.
 * @param r - Captured stock resolver result.
 * @param digest - Archive recovered from the release manifest.
 */
export function checkNamedNullInstall(host,r,digest)
{
	assert.ok(Object.hasOwn(files,host));assert.match(digest,/^[0-9a-f]{64}$/u);
	assert.match(r.toolVersion,/^\d+\.\d+(?:\.\d+)*$/u);
	if(host==="python")
	{assert.deepEqual(r,namedNullWheelReport(r.report,"/wheelhouse/"+files.python,digest));return;}
	const full=files.ruby.slice(0,-4);
	assert.deepEqual(r,{requested: [name+"="+version],selected: name,version,file: files.ruby,archive: digest,manager: "gem",toolVersion: r.toolVersion,stdout: "Successfully installed "+full+"\n1 gem installed\n",specs: [full+".gemspec"]});
}
