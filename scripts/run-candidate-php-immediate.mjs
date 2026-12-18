/** @file Run source and reviewed synchronous cursors through a script-free native PHP Composer install. */
import {runDialsProducer} from "./lib/candidate-dials-producer.mjs";
import {installPhpDials,phpDialsPackage} from "./lib/candidate-php-immediate-install.mjs";
await runDialsProducer({
	target: "php-native"
	, treePin: "c331316a8c5711ba79fa8f858e58a203bc3f458adb57bd40a01ee788e1b85ed4"
	, sourcesPin: "4737fe96d73b08ba5d8d8aa6362d2d529c9da7951948860bc66454fbeb241539"
	, start: (r,p)=>r+"/"+p+": clean native PHP Dials build and Composer install"
	, installed: (r,p)=>r+"/"+p+" verified "
	, finish: "Verified native PHP Dials groups: "
	, inspect: phpDialsPackage,install: installPhpDials});
