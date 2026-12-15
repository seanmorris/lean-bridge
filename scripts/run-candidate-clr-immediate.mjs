/** @file Build and exercise four independent Acme.Dials NuGet packages from the frozen candidate. */
import {runDialsProducer} from "./lib/candidate-dials-producer.mjs";
import {clrDialsTree,clrDialsInputs,clrDialsPackage,installClrDials} from "./lib/candidate-clr-immediate-install.mjs";
await runDialsProducer({
	target: "nuget",treePin: clrDialsTree,sourcesPin: clrDialsInputs
	, start: (route,pass)=>route+"/"+pass+": clean NuGet Dials build and SDK-free C# applications"
	, installed: (route,pass)=>route+"/"+pass+" verified "
	, finish: "Verified NuGet Dials groups: "
	, inspect: ps=>({package: clrDialsPackage(ps)}),install: installClrDials});
