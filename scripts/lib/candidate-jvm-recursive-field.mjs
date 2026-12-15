/** @file Public recursive-field facts shared by the producer and independent replay. */
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {callbackJvmLibraries} from "./candidate-callback-maven-mirror.mjs";
import {packetRuntimeClosure} from "./candidate-jvm-packet-replay.mjs";
import {mavenFeedRecordSha} from "./candidate-jvm-maven-prerequisites.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
export const fieldProfiles=["java","kotlin"],fieldRoutes=["ordinary-source","reviewed-ir"];
export const fieldInputs={trees: ["b3dd46b773fb7ffaaf58207b7896b0675495516e5c6e8d8814e697043a6a78ab","f2f840085b90afbf8855afa2c1886ac76500d92732c94337793952ac3c565fc0"]
	, inputs: "3f2ef200c072475b632c9194edb796ea927b35d8b25e9d77f23db8533cd879e0"
	, review: "7e9a6b7e08de56aa8921798e0170af918c341d36d2bf74f293025de6485596c5"
	, sites: [{shape: "recursive",member: "tree",position: "field",record: "lean:Recursive.Envelope",declaration: "lean:Recursive.envelope"}]};
const ns="org.leanbridge.recursive",namespace=p=>p==="java"?ns:ns+".kotlin";
/**
 * Load the JVM recursive field clients.
 */
export async function fieldClients()
{
	const sources={};for(const [i,p] of fieldProfiles.entries())
		sources[p]=await readFile(new URL("../../tests/fixtures/candidate-jvm-recursive-field/Consumer."+["java","kt"][i],import.meta.url),"utf8");
	return sources;
}
/**
 * Identify the expected rejected field access.
 *
 * @param p - Downstream language profile.
 */
export function fieldRejection(p)
{
	assert.ok(fieldProfiles.includes(p));const java=p==="java";
	const expr=java?'new Envelope("not a Tree", e.alternatives(), e.fallback(), e.outcome(), e.marker())':'Envelope("not a Tree", e.alternatives, e.fallback, e.outcome, e.marker)';
	return {
		id: "envelope/wrong-field"
		, source: "import "+namespace(p)+".*;\n"+(java?"class Invalid { void wrong(Envelope e) { "+expr+"; } }":"fun wrong(e: Envelope) { "+expr+" }")+"\n"
		, expectation: {kind: "compile-rejection",diagnostic: java?"compiler.err.cant.apply.symbol":"ARGUMENT_TYPE_MISMATCH"}};
}
/**
 * Select the JVM field package.
 *
 * @param ps - Packages in the receipt.
 */
export function fieldPackage(ps)
{
	assert.equal(ps.length,1);const [p]=ps;assert.deepEqual([p.role,p.ecosystem,p.target,p.profile,p.name,p.version,p.runtimeDelivery,p.requires],
		["component","maven","maven","native-library-v1","org.leanbridge:recursive","1.0.0","embedded",[]]);
	assert.deepEqual(p.artifacts.map(a=>a.path).sort(),["archives/recursive-1.0.0.jar","archives/recursive-1.0.0.pom"]);return p;
}
/**
 * Bind the compiler return to the independently opened model, configuration, JAR and POM.
 *
 * @param c - Recorded application or producer evidence.
 * @param options - Author configuration and expected JVM build identities.
 * @param options.route - Ordinary Lean source or reviewed binding route.
 * @param options.pass - First or second isolated build.
 * @param options.tree - Expected source tree digest.
 * @param options.model - Binding model emitted for this route.
 * @param options.binding - Public binding identity.
 * @param options.pkg - Package record from the release receipt.
 * @param options.receipt - Authenticated package receipt.
 * @param options.config - Original author and consumer configuration.
 * @param options.roots - Previously seen build roots used to check isolation.
 */
export function checkFieldCompiler(c,{route,pass,tree,model,binding,pkg,receipt,config,roots})
{
	const reviewed=route==="reviewed-ir";assert.ok(fieldRoutes.includes(route)&&["first","second"].includes(pass));
	assert.equal(tree,fieldInputs.trees[Number(reviewed)]);
	assert.deepEqual(c,{
		product: workshopPackageProduct
		, route
		, pass
		, author: c.author
		, output: c.output
		, cache: {policy: "off",directory: null}
		, targets: ["maven"]
		, tree
		, receipt
		, binding
		, runtime: pkg.runtimeIdentity
		, archives: {maven: pkg.artifacts}
		, model
		, config: sha256(canonicalJson(config))
		, review: reviewed?fieldInputs.review:null});
	for(const id of [c.author,c.output])
	{assert.match(id,/^[a-f0-9]{64}$/u);assert.ok(!roots.has(id),"reused recursive field build directory");roots.add(id);}
}
/**
 * Match observed field values to the JVM package and source.
 *
 * @param p - Downstream language profile.
 * @param result - Observed result of the operation.
 * @param pkg - Package record from the release receipt.
 * @param binding - Public binding identity.
 * @param sites - Public call sites exercised by the client.
 * @param source - Source of the downstream client.
 */
export function fieldObservations(p,result,pkg,binding,sites,source)
{
	assert.ok(fieldProfiles.includes(p));const {jvm: j,observation: o}=result;
	for(const k of ["offline","emptyRepository","emptyUserHome","resolvedClasspathOnly","installedSourcesRemoved","compilerFreeExecution","runtimeOnlyExecution","normalExitCleanup","repeatExecution","localLibraries","publicApiOnly","runtimeOverridesDisabled","exactPublicSignatures","handoffRemovedBeforeExecution"])assert.equal(j[k],true,k);
	const jar=pkg.artifacts.find(a=>a.path.endsWith(".jar")),pom=pkg.artifacts.find(a=>a.path.endsWith(".pom"));
	assert.deepEqual([j.bindingIrSha256,j.archiveSha256,j.pomSha256,j.consumerSourceSha256,j.signaturesSha256,sha256(canonicalJson(j.dependencies))],
		[binding,jar.sha256,pom.sha256,sha256(source),sha256(canonicalJson(sites)),mavenFeedRecordSha]);
	packetRuntimeClosure(j,{bytes: jar.bytes,sha256: jar.sha256});
	assert.deepEqual(Object.fromEntries(j.resolvedDependencies.map(d=>[d.mavenPath,d.sha256])),callbackJvmLibraries);
	assert.equal(j.javacVersion,"javac 22.0.2");assert.equal(o.jvmVersion,"22.0.2");
	if(p==="kotlin")
	{assert.equal(o.hostVersion,"2.2.0");assert.match(j.kotlin.version,/kotlinc-jvm 2\.2\.0 /u);}else assert.equal(o.hostVersion,"22.0.2");
	assert.deepEqual([o.profile,o.module,o.errors,o.nativeRootCount,o.nativeLibraries],[p,namespace(p),[],1,j.nativeLibraries]);assert.match(o.apiLocation,/\/relocated\/package\.jar$/u);
	checkFieldResults(p,o.results);
	return {
		results: o.results
		, source: j.consumerSourceSha256
		, installed: j.packageReceiptSha256
		, libraries: j.nativeLibraries
		, classes: j.deployment
		, tools: [j.javacVersion,j.kotlin?.version??o.hostVersion]
		, runtimeModules: j.runtimeModules};
}
/**
 * Verify field results for the JVM caller.
 *
 * @param p - Downstream language profile.
 * @param results - Recorded client results.
 */
export function checkFieldResults(p,results)
{
	assert.equal(results.length,4);for(const [i,n] of [0,12].entries())assert.deepEqual(results[i],{id: "envelope/depth-"+n,status: "matched",observed: {integer: String(n)},independentCopy: true});
	const cycle=results[2];assert.ok(typeof cycle.message==="string"&&cycle.message.length>0);
	assert.deepEqual(cycle,{id: "envelope/cycle",status: "rejected-as-expected",exception: "IllegalArgumentException",message: cycle.message,recovered: true,recovery: {integer: "0"}});
	const neg=fieldRejection(p),last=results[3];assert.deepEqual([last.id,last.status,last.sourceSha256,last.diagnostics.map(d=>d.code)],
		[neg.id,"rejected-at-compile-time",sha256(neg.source),[neg.expectation.diagnostic]]);
}
