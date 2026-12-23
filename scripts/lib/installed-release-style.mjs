/**
 * Keep the reviewed CLI sources and archived consumer test vectors byte-exact.
 * The manifest lists inputs from 5f6cc9d and the five TypeScript sources
 * authenticated by the December 22 installed-client review.
 * Remove a pin when replacing an input; never regenerate it to bless a lint run.
 *
 * @file
 */
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import pins from "../../config/installed-release-style.v1.json" with { type: "json" };

const root = fileURLToPath(new URL("../../", import.meta.url));
const digests = new Map(Object.entries(pins).map(([path, hash]) => [resolve(root, path), hash]));
const style = new Set([
	"@stylistic/operator-linebreak"
	, "jsdoc/require-description"
	, "jsdoc/require-file-overview"
	, "jsdoc/require-jsdoc"
	, "jsdoc/require-param"
	, "jsdoc-exported-arrow/require-jsdoc"
	, "sm-no-saccade-style/allman-tabs"
	, "sm-no-saccade-style/final-comma-line"
	, "sm-no-saccade-style/leading-comma-lists"
	, "sm-no-saccade-style/leading-operators"
	, "sm-no-saccade-style/no-space-control-paren"
]);

// Check the text actually being linted, including unsaved editor changes.
// ESLint runs preprocess and postprocess synchronously for each physical file.
const reviewed = new Set();
export const installedReleaseStyle = {
	files: Object.keys(pins)
	, processor: {
		preprocess: (text, filename) => {
			reviewed.delete(filename);
			if(digests.get(filename) === createHash("sha256").update(text).digest("hex"))
				reviewed.add(filename);
			return [text];
		}
		, postprocess: ([messages], filename) => {
			if(!reviewed.delete(filename)) return messages;
			return messages.filter(message => message.fatal || !style.has(message.ruleId));
		}
		, supportsAutofix: true
	}
};
