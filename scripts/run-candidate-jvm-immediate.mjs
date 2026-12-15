/** @file Build ordinary and reviewed Dials twice; install and execute both Maven language facades each time. */
import {runDialsProducer} from "./lib/candidate-dials-producer.mjs";
import {jvmDialsTree,jvmDialsInputs,jvmDialsPackage,installJvmDials} from "./lib/candidate-jvm-immediate-install.mjs";
await runDialsProducer({
	target: "maven",treePin: jvmDialsTree,sourcesPin: jvmDialsInputs
	, start: (r,p)=>r+"/"+p+": clean Maven Dials build and separate Java and Kotlin applications"
	, installed: (r,p)=>r+"/"+p+" verified "
	, finish: "Verified Maven Dials groups: "
	, inspect: ps=>({package: jvmDialsPackage(ps)}),install: installJvmDials});
