/** @file Exercise the real stock resolvers against the historical ordinary wheel and gem; no successor credit. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {copyFile,mkdir,mkdtemp,realpath,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {basename,join} from "node:path";
import {readVerifiedPackageSetReceipt} from "../src/release/package-set-receipt.mjs";
import {copiedCleanEnvironment} from "../tests/helpers/copied-fixture-install.mjs";
import {installFinContainerEdgeRuby} from "../tests/helpers/fin-container-edge-ruby-closure.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {checkNamedNullInstall,installNamedNullGem,installNamedNullWheel} from "./lib/successor-scripting-null-install.mjs";

const [py,rb,gem,zip,...extra]=process.argv.slice(2);assert.ok(py&&rb&&gem&&!extra.length);
const python=await realpath(py),ruby=await realpath(rb),gemCommand=await realpath(gem);
const a={id: 16211369010,size_in_bytes: 153199336,digest: "sha256:f1aa84724c2467ed8736d9a527626cda685fd118b4ab2e417fc5d8f32bd113bb"};
await withBoundedCandidateArchive(a,zip,240,async root=>{
	const handoff=join(root,"handoff"),{receipt}=await readVerifiedPackageSetReceipt({receiptPath: join(handoff,"package-set-receipt.json")});
	for(const host of ["python","ruby"])
	{
		const [artifact]=receipt.packages.find(p=>p.target===(host==="python"?"pypi":"rubygems")).artifacts;
		const scratch=await mkdtemp(join(tmpdir(),"lb-named-null-control-"));
		try
		{
			const feed=join(scratch,"feed");await mkdir(feed);const archive=join(feed,basename(artifact.path)),archiveSha256=artifact.sha256;
			await copyFile(join(handoff,artifact.path),archive);
			let resolution;
			if(host==="ruby")
			{
				({resolution}=await installFinContainerEdgeRuby({command: ruby,gemCommand,root: scratch,archive,archiveSha256,installByName: installNamedNullGem}));
				console.log("RubyGems installed the original gem by name; file closure verified.");
			}
			else
			{
				// Selection only: do not load a manylinux_2_38 binary on a host with an older libc.
				const runPip=args=>{
					const i=args.indexOf("install");assert.ok(i>=0);
					execFileSync(python,["-I","-B","-m","pip","--isolated",...args.slice(0,i+1),"--dry-run","--ignore-installed","--platform=manylinux_2_38_x86_64",...args.slice(i+1)],{cwd: scratch,env: {...copiedCleanEnvironment,HOME: scratch}});
				};
				resolution=await installNamedNullWheel({root: scratch,archive,archiveSha256,runPip});
				console.log("pip selected the original wheel by name and hash (target-platform dry run).");
			}
			checkNamedNullInstall(host,resolution,archiveSha256);
		}
		finally
		{await rm(scratch,{recursive: true});}
	}
});
console.log("Historical control only: zero successor positions.");
