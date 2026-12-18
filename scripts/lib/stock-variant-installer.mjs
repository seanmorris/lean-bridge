/** @file Send only an authenticated archive, caller and install diagnostics to a stock no-network C/C++ consumer. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {cpanConsumerModules,runOfflineLinuxConsumer} from "./repaired-perl-tariff-container.mjs";
import {nativeUnitImage} from "./repaired-native-unit-installs.mjs";
import {measureStockNativeCompilers} from "./stock-native-compiler.mjs";
/**
 * Load the stock variant installer from the pinned checkout.
 *
 * @param checkout - Path to the immutable producer checkout.
 */
export async function stockVariantInstaller(checkout)
{
	const kit=await realpath(checkout),git=(...args)=>execFileSync("git",args,{cwd: kit});
	assert.equal(git("rev-parse","HEAD").toString().trim(),workshopPackageProduct);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);
	const repo=fileURLToPath(new URL("../../",import.meta.url)),worker=join(repo,"scripts/stock-variant-client.mjs"),compilers=measureStockNativeCompilers();
	const helpers=cpanConsumerModules(kit,["tests/helpers/variant-sdk-relocation.mjs","src/build/native-artifacts.mjs"]);
	for(const path of helpers)assert.deepEqual(await readFile(path),git("show","HEAD:"+relative(kit,path)));
	const files=[...cpanConsumerModules(repo,[worker]),...helpers],records=[];
	return {compilers,records,image: nativeUnitImage

		, /**
		 * Install the variant archive offline and compare the deployed client with the producer.
		 *
		 * @param r - Original variant package and application observations.
		 * @param archive - Path to the verified package archive.
		 * @param manifestBytes - Original manifest to bind to the isolated run.
		 */
		async install(r,archive,manifestBytes){
			const pkg=r.packages[0],group=r.transport??"cpp",source=r.consumerSha256,manifest=sha256(manifestBytes);
			const caller=join(kit,"tests/fixtures/variant-consumers",group==="cpp"?"cpp.cpp":group==="gmp"?"c.c":"c-basic.c");assert.equal(sha256(await readFile(caller)),source);
			const dir=await mkdtemp(join(tmpdir(),"stock-variant-"));
			try
			{
				const input=join(dir,"input.json"),bytes=canonicalJson({pkg,source,group,manifest}),pin=sha256(bytes);await writeFile(input,bytes,{flag: "wx"});
				const response=runOfflineLinuxConsumer(worker,[kit,input,pin,archive,caller],[...files,input,archive,caller],nativeUnitImage,768);
				assert.equal(response.pin,pin);const {result}=response;assert.deepEqual(result.runs,r.runs);assert.deepEqual(result.deployment.stages,r.deployment.stages);
				assert.equal(result.executableSha256,result.deployment.binaries["variant-pkg"]);
				records.push({host: pkg.target,group,route: r.path,archive: pkg.artifacts[0],source,manifest,receipt: r.receiptSha256,...result});
				console.log("Reinstalled variant SDK:",group,r.path,"pkg-config and CMake; moved and reoccupied");
			}finally
			{await rm(dir,{recursive: true});}}
	};
}
