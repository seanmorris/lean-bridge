/** @file Qualify only Perl's direct borrowed callback argument and returned leased closure. */
import assert from "node:assert/strict";
import { canonicalJson,sha256 } from "../../src/capsule/node.mjs";
import { hashBindingIr } from "../../src/binding-ir/canonical.mjs";
import { directIdentityContract,directIdentityPositions,directIdentitySource,identityRoutes } from "./candidate-callable-identity.mjs";
import { addPerlCallableCells } from "./candidate-perl-callable-cells.mjs";

const name="direct-callable-identity-perl",passes=["first","second"];
const observation={primitive: "uint32",validCases: 4,rejectedCases: 4,checks: 450};
/**
 * Re-read four installed models and all 32 independently qualified relocation traces.
 *
 * @param base - Original CPAN corpus receipt already accepted on this candidate.
 * @param member - Bounded ZIP member reader.
 * @param source - Public Perl program at the candidate revision.
 */
export function replayPerlIdentity(base,member,source)
{
	const caller=directIdentitySource("perl",source);assert.equal(base.caller,caller);
	return base.rows.map(row=>({path: row.path
		, passes: passes.map(pass=>{
		const dir=pass+"/"+row.path,raw=member(dir+"/model.json"),model=JSON.parse(raw);
		assert.deepEqual([sha256(raw),hashBindingIr(model.bindingIr),model.bindingIrSha256],[row.model,row.binding,row.binding]);
		const contract=directIdentityContract(model.bindingIr);assert.deepEqual(contract,directIdentityPositions);
		const traces=row.installs.map((i,j)=>{
			const bytes=member([dir,"installs",i.configuration,i.mode,"report.json"].join("/")),r=JSON.parse(bytes);
			const digest=sha256(bytes);assert.equal(digest,base.evidence[pass][row.path][j]);
			assert.deepEqual([r.caller,r.configuration,r.mode,r.interpreter.executableSha256,r.result.abiKey,r.relocated,r.stdout,r.relocatedStdout],[caller,i.configuration,i.mode,i.interpreter,i.abi,true,i.stdout,i.stdout]);
			assert.deepEqual(r.result.primitives.filter(p=>p.primitive==="uint32"),[observation]);
			for(const [k,op] of ["runtime","component"].entries())
				assert.deepEqual([r.traces[op].operation,r.traces[op].archive],[i.operations[k],row.packages.find(p=>p.role===op).artifacts[0].sha256]);
			return digest;
		});
			return {pass,model: row.model,binding: row.binding,contract,traces,observation};})
	}));
}

/**
 * Join the supplement to the exact previously accepted ABI, package and caller receipts.
 *
 * @param exact - Qualified matrix rows.
 * @param ledger - Candidate pins.
 * @param read - Compact receipt reader.
 */
export function addPerlIdentityCells(exact,ledger,read)
{
	const pin=ledger.perlIdentity;if(!pin) return 0;
	assert.equal(addPerlCallableCells(new Map(),ledger,read),152);
	const bytes=read("perl-callables"),base=JSON.parse(bytes),raw=read(name),r=JSON.parse(raw);
	assert.equal(sha256(raw),pin.sha256);assert.equal(raw.toString(),canonicalJson(r));assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.source,r.zip,r.caller],[1,"installed-perl-direct-callable-identity",ledger.candidate,sha256(bytes),base.hosted.digest,base.caller]);
	assert.deepEqual(r.routes.map(v=>v.path),identityRoutes);const cells=[];
	for(const [k,v] of r.routes.entries())
	{
		const original=base.rows[k];assert.equal(v.path,original.path);assert.deepEqual(v.passes.map(p=>p.pass),passes);
		for(const p of v.passes)
			assert.deepEqual([p.model,p.binding,p.contract,p.traces,p.observation],[original.model,original.binding,directIdentityPositions,base.evidence[p.pass][v.path],observation]);
		for(const [shape,{position}] of Object.entries(directIdentityPositions)) cells.push(["perl",shape,v.path,position].join("/"));
	}
	assert.ok(cells.every(id=>!exact.has(id)));for(const id of cells) exact.set(id,{evidence: name,voComment: pin.voComment});return cells.length;
}
