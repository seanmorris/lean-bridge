/**
 * Formats JavaScript and TypeScript source for the demo pages without owning browser DOM.
 * It only wraps runs of the source in spans, so the text of the result is the source itself.
 *
 * @file
 */

const keywords = new Set([
	"await", "break", "case", "catch", "class", "const", "continue", "debugger"
	, "default", "delete", "do", "else", "export", "extends", "false", "finally"
	, "for", "function", "if", "import", "in", "instanceof", "let", "new", "null"
	, "return", "super", "switch", "this", "throw", "true", "try", "typeof"
	, "undefined", "var", "void", "while", "yield"
]);
// Words that are keywords only where the grammar expects one. A property or label of the same
// name stays plain: `node.as`, `{ from: 1 }`.
const contextualKeywords = new Set(["as", "async", "from", "of"]);
const typeScriptKeywords = new Set([
	"abstract", "asserts", "declare", "enum", "implements", "infer", "interface"
	, "is", "keyof", "namespace", "private", "protected", "public", "readonly"
	, "satisfies", "type", "unique"
]);
const typeScriptTypes = new Set([
	"any", "bigint", "boolean", "never", "number", "object", "string"
	, "symbol", "unknown"
]);
const declarationKeywords = new Set(["class", "enum", "function", "interface", "namespace", "type"]);
// After one of these a slash starts a regular expression, not a division.
const expressionKeywords = new Set([
	"await", "case", "delete", "do", "else", "in", "instanceof", "new", "of"
	, "return", "throw", "typeof", "void", "yield"
]);
const escapeHtml = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
	.replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const identifierStart = /[A-Za-z_$]/u;
const identifierPart = /[A-Za-z0-9_$]/u;
const numberPattern = /(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)n?/uy;

/**
 * Find the end of a quoted string that starts at `start`. An unterminated string ends with its line.
 *
 * @param source Whole source text.
 * @param start Index of the opening quote.
 */
const quotedEnd = (source, start) => {
	const quote = source[start];
	let cursor = start + 1;
	while(cursor < source.length && source[cursor] !== "\n")
	{
		if(source[cursor] === "\\") cursor += 2;
		else if(source[cursor++] === quote) return cursor;
	}
	return Math.min(cursor, source.length);
};

/**
 * Find the end of a template literal, including its `${}` expressions and any template inside them.
 *
 * @param source Whole source text.
 * @param start Index of the opening backtick.
 */
const templateEnd = (source, start) => {
	let cursor = start + 1;
	let depth = 0;
	while(cursor < source.length)
	{
		const character = source[cursor];
		if(character === "\\") cursor += 2;
		else if(depth === 0 && character === "`") return cursor + 1;
		else if(depth === 0 && character === "$" && source[cursor + 1] === "{")
		{
			depth = 1; cursor += 2;
		}
		else if(depth > 0 && character === "`") cursor = templateEnd(source, cursor);
		else if(depth > 0 && (character === "'" || character === '"')) cursor = quotedEnd(source, cursor);
		else
		{
			if(depth > 0 && character === "{") depth++;
			if(depth > 0 && character === "}") depth--;
			cursor++;
		}
	}
	return source.length;
};

/**
 * Find the end of a regular expression literal on one line, or -1 when the slash is not one.
 *
 * @param source Whole source text.
 * @param start Index of the opening slash.
 */
const regularExpressionEnd = (source, start) => {
	let cursor = start + 1;
	let inClass = false;
	while(cursor < source.length && source[cursor] !== "\n")
	{
		const character = source[cursor];
		if(character === "\\") cursor += 2;
		else
		{
			if(character === "[") inClass = true;
			else if(character === "]") inClass = false;
			else if(character === "/" && !inClass)
			{
				cursor++;
				while(cursor < source.length && /[a-z]/u.test(source[cursor])) cursor++;
				return cursor;
			}
			cursor++;
		}
	}
	return -1;
};

/**
 * Format escaped JavaScript or TypeScript source as syntax-highlighted HTML.
 *
 * @param source Exact source text to render.
 * @param options Formatting choices.
 * @param options.typescript Also mark TypeScript's own keywords and built-in type names.
 */
export const highlightScript = (source, { typescript = false } = {}) => {
	let result = "";
	let cursor = 0;
	// The last token that was not white space or a comment: its kind and text.
	let previous = { kind: "start", text: "" };
	let declarationExpected = false;
	const plain = end => {
		result += escapeHtml(source.slice(cursor, end)); cursor = end;
	};
	const token = (kind, end) => {
		result += `<span class="token-${kind}">${escapeHtml(source.slice(cursor, end))}</span>`; cursor = end;
	};
	const regularExpressionAllowed = () => previous.kind === "start" || previous.kind === "operator"
		|| previous.kind === "keyword" && expressionKeywords.has(previous.text);
	while(cursor < source.length)
	{
		const character = source[cursor];
		if(/\s/u.test(character))
		{
			let end = cursor + 1;
			while(end < source.length && /\s/u.test(source[end])) end++;
			plain(end); continue;
		}
		if(character === "/" && source[cursor + 1] === "/")
		{
			const end = source.indexOf("\n", cursor);
			token("comment", end < 0 ? source.length : end); continue;
		}
		if(character === "/" && source[cursor + 1] === "*")
		{
			const end = source.indexOf("*/", cursor + 2);
			token("comment", end < 0 ? source.length : end + 2); continue;
		}
		if(character === '"' || character === "'" || character === "`")
		{
			token("string", character === "`" ? templateEnd(source, cursor) : quotedEnd(source, cursor));
			previous = { kind: "string", text: "" }; declarationExpected = false; continue;
		}
		if(character === "/" && regularExpressionAllowed())
		{
			const end = regularExpressionEnd(source, cursor);
			if(end > 0)
			{
				token("string", end);
				previous = { kind: "string", text: "" }; declarationExpected = false; continue;
			}
		}
		numberPattern.lastIndex = cursor;
		const number = /\d/u.test(character) ? numberPattern.exec(source) : null;
		if(number)
		{
			token("number", cursor + number[0].length);
			previous = { kind: "number", text: number[0] }; declarationExpected = false; continue;
		}
		if(identifierStart.test(character))
		{
			let end = cursor + 1;
			while(end < source.length && identifierPart.test(source[end])) end++;
			const word = source.slice(cursor, end);
			let next = end;
			while(next < source.length && /\s/u.test(source[next])) next++;
			// A member name, or a property or parameter name before its colon, is never a keyword.
			const named = previous.text === "." || source[next] === ":" || source[next] === "?" && source[next + 1] === ":";
			const contextual = contextualKeywords.has(word) || typescript && typeScriptKeywords.has(word);
			const keyword = keywords.has(word) && previous.text !== "." || contextual && !named;
			if(declarationExpected && !keyword)
			{
				token("declaration", end); previous = { kind: "identifier", text: word };
			}
			else if(keyword)
			{
				token("keyword", end); previous = { kind: "keyword", text: word };
			}
			else
			{
				if(/^[A-Z]/u.test(word) || typescript && typeScriptTypes.has(word) && !named) token("type", end);
				else plain(end);
				previous = { kind: "identifier", text: word };
			}
			declarationExpected = keyword && declarationKeywords.has(word);
			continue;
		}
		// Punctuation. After a closing bracket a slash divides; after anything else here it may open a pattern.
		previous = { kind: character === ")" || character === "]" || character === "}" ? "close" : "operator", text: character };
		declarationExpected = false;
		plain(cursor + 1);
	}
	return result;
};
