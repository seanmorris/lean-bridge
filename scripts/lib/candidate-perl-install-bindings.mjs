/** @file Link installed records to the two archives and the actual interpreter, not just an ABI label. */
import assert from "node:assert/strict";
import {assertCheckedRecordPerlIdentity} from "../../tests/helpers/checked-record-perl-install.mjs";
import {perlProofConfigs} from "./candidate-perl-proof.mjs";

const digest=v=>assert.match(v,/^[0-9a-f]{64}$/u);
const roles=["component","runtime"];
/**
 * Match the Perl application to the installed modules and interpreter configurations.
 *
 * @param client - Downstream application under test.
 * @param packages - Packages supplied to the installed application.
 * @param executables - Perl interpreters selected for the installation.
 */
export function checkPerlInstallBindings(client,packages,executables)
{
	assert.deepEqual(packages.interpreters,executables);
	assert.deepEqual(Object.keys(executables).sort(),perlProofConfigs);
	Object.values(executables).forEach(digest);
	assert.equal(new Set(Object.values(executables)).size,perlProofConfigs.length);
	for(const role of roles)
	{
		assert.equal(client[role],packages[role].archive);
		const variants=packages[role].prebuilt;
		assert.deepEqual(variants.map(v=>[v.abi.api_version,v.abi.useithreads].join(":")).sort(),["36:","36:define","38:","38:define"]);
		variants.forEach(v=>digest(v.payload));
	}
	for(const row of client.installs)
	{
		const {configuration,mode,interpreter}=row,id=interpreter.identity;
		assert.equal(interpreter.configuration,configuration);assertCheckedRecordPerlIdentity(configuration,id);
		assert.equal(interpreter.executableSha256,executables[configuration]);digest(row.files);
		const matched=roles.map(role=>{
			const t=row.traces[role];digest(t.receipt);digest(t.trace);
			assert.equal(t.archive,packages[role].archive);assert.ok(["prebuilt-only","build-xs"].includes(mode));
			assert.equal(t.operation,mode==="prebuilt-only"?"prebuilt-xs":"generated-xs-only");
			const candidates=packages[role].prebuilt.filter(({abi})=>abi.api_revision==="5"&&abi.api_version===id.version.split(".")[1]
				&&["archname","useithreads","usemultiplicity","ivsize","ptrsize"].every(k=>abi[k]===(id[k]??"")));
			assert.equal(candidates.length,1,role+" has no unique variant for "+configuration);
			return candidates[0].abi;
		});
		assert.deepEqual(matched[0],matched[1]);
	}
}
