/** @file Replay a successful signature suite from the original PHP-Wasm package uploads. */
import {replayInstalledSignatures} from "./lib/replay-installed-signatures.mjs";
import {zendSignatureInputs,zendSignaturePins} from "./lib/candidate-zend-signatures.mjs";
import {fetchZendSignatureOrigin,zendProducerFor} from "./lib/candidate-zend-signature-origin.mjs";
import {replayZendSignatureRoute} from "./lib/candidate-zend-signature-replay.mjs";
await replayInstalledSignatures(process.argv.slice(2),{
	label: "PHP-Wasm"
	, scope: "installed-php-wasm-signatures"
	, pins: zendSignaturePins
	, maxMiB: 128
	, inputs: zendSignatureInputs
	, origin: fetchZendSignatureOrigin
	, producer: zendProducerFor
	, replay: replayZendSignatureRoute});
