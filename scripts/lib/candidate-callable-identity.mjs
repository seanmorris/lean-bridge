/** @file Distinguish a direct borrowed host function from a leased Lean-produced closure. */
import assert from "node:assert/strict";
import { sha256 } from "../../src/capsule/node.mjs";

export const identitySources={
	"npm-direct-corpus": ["node-javascript","node-typescript","browser-javascript","browser-react","browser-worker"]
	, "jvm-partial-corpus": ["java","kotlin"]
	, "cargo-corpus": ["rust"]
	, "nuget-corpus": ["dotnet"]
	, "rubygems-corpus": ["ruby"]
};
export const identityRoutes=["ordinary-source","reviewed-ir"];
export const directIdentityPositions={
	callback: {export: "lean:Callables.callUInt32",type: "bridge:Callbackc76efe1884eeff08ff2b",position: "parameter"}
	, closure: {export: "lean:Callables.makeUInt32",type: "bridge:Callbackea2c714cebe6af1d7b38",position: "result"}
};
const one=a=>{assert.equal(a.length,1);return a[0];};
const pins=(l,key)=>({
	"npm-direct-corpus": l.npmDirectCorpus[key]
	, "jvm-partial-corpus": l.jvmPartial[key]
	, "cargo-corpus": l.cargoCorpus.sha256
	, "nuget-corpus": l.nugetCorpus.sha256
	, "rubygems-corpus": l.rubyCorpus.sha256
}[key]);

/**
 * Load only an already accepted corpus receipt and its exact hosted archive.
 *
 * @param ledger - Candidate ledger.
 * @param read - Evidence reader.
 * @param key - Source receipt.
 */
export function identityBase(ledger,read,key)
{
	assert.ok(Object.hasOwn(identitySources,key)); const bytes=read(key),base=JSON.parse(bytes);
	assert.equal(sha256(bytes),pins(ledger,key)); assert.equal(base.candidate,ledger.candidate);
	assert.deepEqual(base.results.callables.map(r=>r.path),identityRoutes);
	assert.equal(base.hosted.artifact.apiDigest,"sha256:"+base.hosted.artifact.sha256);
	// The independently accepted Maven receipt explicitly retains its failing sibling.
	if(key==="jvm-partial-corpus") assert.equal(base.scope,"partial-jvm-callables-compounds"); else assert.deepEqual(base.failures,[]);
	return base;
}

/**
 * Verify each operation's exact boundary and provenance. Matching two callable
 * types by spelling would not distinguish a host callback from a Lean closure.
 *
 * @param ir - Binding IR read from the authenticated candidate package or its verified model.
 */
export function directIdentityContract(ir)
{
	const declaration=id=>one(ir.declarations.filter(d=>d.id==="lean:Callables."+id && d.source.declaration==="Callables."+id));
	const u32={kind: "primitive",name: "uint32"},bool={kind: "primitive",name: "bool"};
	const take=declaration("callUInt32"),give=declaration("makeUInt32"), [v,cb]=take.parameters;
	assert.equal(take.parameters.length,2); assert.deepEqual(v.type,u32); assert.deepEqual(take.result.type,u32);
	assert.deepEqual(give.parameters.map(p=>p.type),[u32]);
	const fn=(site,ownership,scope,args)=>{
		assert.equal(site.type.kind,"named"); assert.equal(site.ownership,ownership); assert.deepEqual(site.lifetime,{scope,anchor: null});
		const type=one(ir.types.filter(t=>t.id===site.type.id && t.kind==="callback")),c=type.callable;
		assert.deepEqual(c.parameters.map(p=>p.type),args); assert.deepEqual(c.result.type,u32);
		assert.deepEqual([c.invocation,c.reentry,c.selfDisposal],["many","same-agent","defer"]);
		assert.ok(c.effects.includes("host-call") && c.effects.includes("fails"));
		return type.id;
	};
	return {callback: {export: take.id,type: fn(cb,"borrow","call",[u32]),position: "parameter"},closure: {export: give.id,type: fn(give.result,"lease","explicit",[bool,u32]),position: "result"}};
}

// These are run-time operations in the original public clients, including
// re-entry, loss of validity or double disposal. A declaration or printed test title is not a caller.
const checks={
	perl: ["['uint32', 'uint32', [0, 1, 2147483648, 4294967295]","LeanBridge::Callables->can($_ . '_' . $suffix) } ('call', 'twice', 'make')","$invocations == 1 && encode($type, $result) eq $changed","$closure = $make->($value)","$closure->call($true, $other)) eq $expected","$closure->call($false, $other)) eq $changed","$call->($other, sub { $closure->call($false, $_[0]) })","$closure->close;","check($closure->closed, 'closed closure')","rejected(sub { $closure->call($false, $value) }, qr/closed/);","quiet(0);"]
	, c: ["CHECK(callables_call_uint32(42, &cb, &result, &error) == CALLABLES_STATUS_OK && ctx.calls == 1)","CHECK(ctx.calls == 0 && strstr(error.message, \"Expired\"))","callables_make_uint32(123, &captured, &error)","_call(captured, true, 7, &result, &error) == CALLABLES_STATUS_OK && result == 123","_dispose(&owned); CHECK(!owned)"]
	, cpp: ["check(api::call_uint32(41, [](uint32_t n) { return n + 1; }) == 42)","rejected([&] { escaped.call(41); })","auto f = api::make_uint32(42); check(f.call(true, 0) == 42)","moved.close(); moved.close(); check(moved.is_closed())"]
	, python: ["check(api.call_uint32(41, lambda value: value + 1) == 42)","rejects(api.LeanBridgeError, lambda: escaped(41))","with api.make_uint32(42) as choose:","check(api.call_uint32(0, lambda value: choose(True, value)) == 42)","check(closure.closed)","rejects(RuntimeError, lambda: closure(True, other))"]
	, javascript: ["equal(api.callUInt32(41, value => value + 1), 42)","equal(calls, 1)","const closure = api.makeUInt32(i); equal(closure(true, 0), i); closure.dispose()","check(alias.disposed","throws(() => closure(true, value)"]
	, ruby: ["API.call_uint32(3) { |n| API.call_uint32(n) { |m| m + 2 } } == 5","rejects(RangeError) { escaped.call(3) }","closure = API.make_uint32(42)","check(closure.call(true, 1) == 42)","check(closure.closed? && live == baseline)"]
	, rust: ["api::call_uint32(41, |v| Ok(v + 1))? == 42","check(escaped.call(41).is_err())","let choose = api::make_uint32(42)?","check(choose.call(true, 0)? == 42)","choose.close()?; choose.close()?;","Err(Error::Closed)"]
	, dotnet: ["Api.CallUint32(41, value => value + 1) == 42","Check(Reenter(12) == 42)","using (var closure = Api.MakeUint32(42))","closure.Invoke(true, 0) == 42","Reject<ObjectDisposedException>","closure.Dispose(); closure.Dispose();"]
	, java: ["Api.callUint32(depth, value -> reenter(depth - 1))","check(reenter(12) == 42)","var closure = Api.makeUint32(42)","closure.invoke(true, 0) == 42","closure.close(); closure.close(); check(closure.isClosed())"]
	, kotlin: ["Api.callUint32(depth.toLong()) { reenter(depth - 1) }","verify(reenter(12) == 42L)","val closure = Api.makeUint32(42)","closure.invoke(true, 0) == 42L","closure.close(); closure.close(); verify(closure.isClosed())"]
};

/**
 * Validate only the selected host's executed source, before recording its digest.
 *
 * @param profile - Actual installed caller, not the ecosystem of the archive.
 * @param source - Source that matches the hosted installed caller.
 */
export function directIdentitySource(profile,source)
{
	const key=["node-javascript","browser-javascript","browser-react","browser-worker"].includes(profile) ? "javascript" : profile;
	assert.ok(Object.hasOwn(checks,key));
	for(const expr of checks[key]) assert.ok(source.includes(expr),"Missing "+profile+" execution: "+expr);
	return sha256(source);
}

/**
 * Join only the two direct positions to their own installed corpus. An export
 * callback does not establish a callback-valued field or nested callback input.
 *
 * @param exact - Existing release cells.
 * @param ledger - Candidate receipt pins.
 * @param read - Compact evidence reader.
 */
export function addCallableIdentityCells(exact,ledger,read)
{
	const key="direct-callable-identity",pin=ledger.callableIdentity,raw=read(key),r=JSON.parse(raw);
	assert.equal(sha256(raw),pin.sha256); assert.equal(r.scope,"installed-direct-callable-identity");
	assert.equal(r.candidate,ledger.candidate); assert.deepEqual(Object.keys(r.bases).sort(),Object.keys(identitySources).sort());
	const expected=directIdentityPositions;
	const newCells=new Map();
	for(const [source,hosts] of Object.entries(identitySources))
	{
		const b=r.bases[source],base=identityBase(ledger,read,source),h=base.hosted;
		assert.deepEqual([b.source,b.run,b.upload,b.zip],[sha256(read(source)),h.runId,h.artifact.id,h.artifact.sha256]);
		assert.deepEqual(b.routes.map(p=>p.path),identityRoutes); const npm=source==="npm-direct-corpus";
		for(const [i,row] of b.routes.entries())
		{
			const original=base.results.callables[i]; assert.equal(row.receipt,original.receipt);
			assert.deepEqual(row.contract,expected); assert.deepEqual(Object.keys(row.callers).sort(),[...hosts].sort());
			if(npm)
			{
				const report=read("npm-report-callables"); assert.equal(sha256(report),base.originals.callables.first.report);
				const installed=JSON.parse(report).runs[i]; assert.equal(installed.path,row.path);
				assert.equal(row.binding,installed.receipt.bindingIrSha256);
				assert.deepEqual(row.archives,[original.component,original.runtime]);
				const t=row.ts;
				assert.deepEqual([t.receiptSha256,t.component,t.runtime],[row.receipt,...row.archives]);
				assert.equal(t.sourceSha256,"be42d1c23882f85b9e364580c989c6f73da95ded9845b3df53dc44dadd09fd57");
				const exports=read("npm-export-positions"); assert.equal(sha256(exports),ledger.npmExportPositions.sha256);
				assert.equal(t.declarationsSha256,JSON.parse(exports).results.callables[i].declarations);
				for(const digest of [t.emittedSha256,t.compilerSha256]) assert.match(digest,/^[0-9a-f]{64}$/u);
				assert.ok(t.node && t.tsc); assert.deepEqual(t.result,{calls: 2,values: [4294967295,7,9],expired: true,disposed: true,recovered: 42});
			}
			else
			{
				assert.equal(row.ts,null); assert.equal(row.binding,original.bindingIr);
				assert.deepEqual(row.archives,(original.artifacts??[original.archive]).map(a=>a.sha256));
			}
			for(const host of hosts)
			{
				const caller=row.callers[host],witness=original.callers?.find(c=>c.profile===host)??original.facts;
				if(host==="node-typescript") assert.deepEqual(caller,{source: row.ts.sourceSha256,result: row.ts.result});
				else if(npm) assert.deepEqual(caller,{source: original.consumerSha256,checks: original.result.checks});
				else assert.deepEqual(caller,{source: witness.source??witness.caller,checks: witness.checks});
				for(const [shape,{position}] of Object.entries(expected))
				{
					const id=[host,shape,row.path,position].join("/");
					assert.ok(!exact.has(id) && !newCells.has(id)); newCells.set(id,{evidence: key,voComment: pin.voComment});
				}
			}
		}
	}
	assert.equal(newCells.size,40);
	for(const [id,claim] of newCells) exact.set(id,claim);
}
