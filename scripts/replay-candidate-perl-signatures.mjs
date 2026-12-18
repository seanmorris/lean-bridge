/** @file Read one original CPAN upload at a time; no compiler or Perl toolchain is needed for replay. */
import {replayInstalledSignatures} from "./lib/replay-installed-signatures.mjs";
import {perlSignatureInputs,perlSignaturePins} from "./lib/candidate-perl-signatures.mjs";
import {fetchPerlSignatureOrigin,perlSignatureProducer,replayPerlSignatureRoute} from "./lib/candidate-perl-signature-replay.mjs";
import {perlSignatureKeys} from "./lib/candidate-perl-signature-cells.mjs";
await replayInstalledSignatures(process.argv.slice(2),{
	label: "CPAN"
	, scope: "installed-cpan-signatures"
	, pins: perlSignaturePins
	, maxMiB: 240
	, inputs: perlSignatureInputs
	, origin: fetchPerlSignatureOrigin
	, producer: ()=>perlSignatureProducer
	, replay: replayPerlSignatureRoute
	, checkCompact: perlSignatureKeys});
