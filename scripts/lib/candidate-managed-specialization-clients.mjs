/** @file Install the original Maven or NuGet package, authenticate its deployment and execute both relocated consumers. */
import assert from "node:assert/strict";
import {mkdir,mkdtemp,readFile,rename,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {sha256} from "../../src/capsule/node.mjs";

export const managedSignatureExt={java: "java",kotlin: "kt",dotnet: "cs"};
export const managedSignatureTrees={"ordinary-source": "d7aeed28691c4a25f2ff742c1fd81ced51ac4e658a5feb04ae6f400c35d5fae5","reviewed-ir": "e9f13b937336670ac2dea9360c9a69f1990e8cc9b6d001b076a890b74160e79e"};
export const managedSignatureSources="10cdb9e88e97668dd38645e98c5f4e634e05040846dc6807ddc8d1bf15d43a61";
/**
 * The original assertions reflect all emitted methods; derive their exact count from the independent boundary program.
 *
 * @param profile - Downstream host language.
 * @param outputs - Original caller and independent boundary stdout, each captured before and after moving.
 */
export function checkManagedSignatureResults(profile,outputs)
{
	assert.ok(Object.hasOwn(managedSignatureExt,profile));assert.equal(outputs.length,2);
	for(const o of outputs)
	{assert.equal(o.length,2);assert.equal(o[0],o[1]);}
	const [original,bounds]=outputs.map(pair=>pair[0]),match=/^([1-9][0-9]*),/u.exec(bounds);assert.ok(match);
	const n=Number(match[1]);assert.ok(Number.isSafeInteger(n) && n>=11);
	assert.equal(bounds,[0n,(1n<<130n)+7n].map(x=>[n,4,37,x,2n*x].join(",")+"\n").join(""));
	const count={java: 2015+5*n,kotlin: 2014+2*n,dotnet: 2015+n}[profile];assert.equal(original,"specialization-ok:"+count+"\n");return count;
}
/**
 * Use Maven's resolved JAR, or restore the single NuGet PackageReference with an empty private cache.
 *
 * @param options - Immutable candidate helpers, original handoff, downstream tools and caller sources.
 * @param options.load - Import the helper from the immutable candidate checkout.
 * @param options.profile - Selected managed consumer.
 * @param options.pkg - Verified package-set entry.
 * @param options.handoff - Directory containing the original archives.
 * @param options.environment - Paths to the hosted downstream compilers and Maven seed.
 * @param options.source - Original candidate consumer bytes.
 * @param options.bounds - Independent boundary consumer bytes.
 * @param options.invalid - Caller source containing the expected invalid operations.
 * @param options.negativeSites - Signature sites expected to reject invalid calls.
 * @param options.checkResults - Validate the observed caller outputs.
 */
export async function runManagedSignatureClient({load,profile,pkg,handoff,environment,source,bounds,invalid,negativeSites,checkResults=checkManagedSignatureResults})
{
	const scratch=await mkdtemp(join(tmpdir(),"lb-specialized-managed-"));
	try
	{
		const jvm=profile!=="dotnet",ext=managedSignatureExt[profile],ar=pkg.artifacts.find(f=>f.path.endsWith(jvm?".jar":".nupkg"));assert.ok(ar);
		let file=join(handoff,ar.path),resolution;
		if(jvm)
		{
			const {installMavenTasks}=await load("tests/helpers/jvm-maven-installed.mjs"),pom=pkg.artifacts.find(a=>a.path.endsWith(".pom"));
			const root=join(scratch,"maven");await writeFile(join(scratch,"settings.xml"),await readFile("tests/fixtures/jvm-sync-io/settings.xml"));
			const env={PATH: "/usr/bin:/bin",HOME: scratch,JAVA_HOME: environment.JAVA_HOME,LEAN_BRIDGE_MAVEN: environment.LEAN_BRIDGE_MAVEN,LEAN_BRIDGE_JVM_TASK_M2_SEED: environment.LEAN_BRIDGE_JVM_IO_M2_SEED};
			const {resolved}=await installMavenTasks(root,scratch,[{proof: pkg,version: pkg.version,paths: [file,join(handoff,pom.path)]}],env,false);
			const components=resolved.filter(f=>basename(f)===basename(ar.path));assert.equal(components.length,1);file=join(root,"installed",components[0]);
			resolution={pom: pom.sha256,resolved: Object.fromEntries(await Promise.all(resolved.map(async f=>[f,sha256(await readFile(join(root,"installed",f)))])))};assert.equal(resolution.resolved[components[0]],ar.sha256);
		}
		const {installFinContainerEdgeJvm,runFinContainerEdgeJvm,verifyFinContainerEdgeJvmEnvironment}=await load("tests/helpers/fin-container-edge-jvm-closure.mjs");
		const {installFinContainerEdgeDotnet,runFinContainerEdgeDotnet,verifyFinContainerEdgeDotnetEnvironment}=await load("tests/helpers/fin-container-edge-dotnet-closure.mjs");
		const observations=[];
		for(const [id,bytes] of [["original",source],["boundary",bounds]])
		{
			const root=join(scratch,id),moved=join(scratch,id+"-relocated");await mkdir(root);await writeFile(join(root,"consumer."+ext),bytes,{flag: "wx"});
			const {context,run}=await (jvm?installFinContainerEdgeJvm:installFinContainerEdgeDotnet)({profile,root,archive: file,archiveSha256: ar.sha256,environment,command: environment.LEAN_BRIDGE_DOTNET});
			const first=await run();await rename(root,moved);const relocated={...context,root: moved};
			const next=await (jvm?runFinContainerEdgeJvm:runFinContainerEdgeDotnet)(relocated);const closure=await (jvm?verifyFinContainerEdgeJvmEnvironment:verifyFinContainerEdgeDotnetEnvironment)(relocated);
			assert.deepEqual([first.stderr,next.stderr],["",""]);observations.push({id,source: sha256(bytes),original: first.stdout,relocated: next.stdout,closure});await rm(moved,{recursive: true});
		}
		let negative;
		if(invalid)
		{
			const root=join(scratch,"invalid");await mkdir(root);await writeFile(join(root,"consumer."+ext),invalid,{flag: "wx"});
			const {managedCompilationDiagnostic,managedDiagnosticCount,managedDiagnosticPattern}=await load("tests/helpers/optional-parameter-installed-contract.mjs");
			await assert.rejects((jvm?installFinContainerEdgeJvm:installFinContainerEdgeDotnet)({profile,root,archive: file,archiveSha256: ar.sha256,environment,command: environment.LEAN_BRIDGE_DOTNET}),e=>{
				const diagnostic=managedCompilationDiagnostic(e),count=managedDiagnosticCount(profile,diagnostic);assert.match(diagnostic,managedDiagnosticPattern(profile));assert.ok(count>=2);
				const lines=negativeSites(profile,invalid,diagnostic,managedDiagnosticPattern(profile));
				negative={source: sha256(invalid),count,lines,diagnostic};return true;
			});
		}
		const checks=checkResults(profile,observations.map(o=>[o.original,o.relocated]));return {archive: ar.sha256,...jvm?{resolution}:{},observations,checks,...negative?{negative}:{}};
	}
	finally
	{await rm(scratch,{recursive: true});}
}
