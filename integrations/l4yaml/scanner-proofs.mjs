/**
 * @file Port only the scanner proofs from L4YAML 0.6.0 to Lean 4.37.1.
 * String.ofList and String.toList no longer reduce to the old representations.
 * Use the public equations instead; the statements and parser are unchanged.
 */
import assert from "node:assert/strict";

/**
 * Apply the proof edits before the optional browser transformations.
 *
 * @param name - Upstream module at the pinned commit.
 * @param bytes - Original UTF-8 Lean source.
 */
export function scannerProofs(name, bytes)
{
	const prefix = "L4YAML.Proofs.Scanner.";
	if(!name.startsWith(prefix)) return bytes;
	const module = name.slice(prefix.length);
	if(module === "ScannerCorrectness")
	{
		// Reduce the record projections before rewriting the pushed array.
		const source = bytes.toString("utf8");
		const start = source.indexOf("lemma emitAt_preserves_ScanInv ");
		const end = source.indexOf("lemma emitAt_preserves_ScanInv_eq ");
		assert.ok(start >= 0 && end > start, name);
		const proof = source.slice(start, end);
		const rule = /unfold ScannerState\.emitAt(?=\n +simp only \[Array\.getElem_push)/gu;
		assert.equal(proof.match(rule)?.length, 3, name);
		return Buffer.from(source.slice(0, start) + proof.replace(rule, "simp only [ScannerState.emitAt]") + source.slice(end));
	}
	if(module === "ScannerLoopInvariant")
	{
		const source = bytes.toString("utf8");
		const line = "  show (cs.flatMap String.utf8EncodeChar).toByteArray.size = (cs.map Char.utf8Size).sum";
		assert.equal(source.split(line).length, 2, name);
		return Buffer.from(source.replace(line,
			"  rw [← String.size_toByteArray, String.toByteArray_ofList, List.utf8Encode_eq_toByteArray]"));
	}
	if(module !== "ScannerPlainContent" && module !== "IndexedScalar") return bytes;
	const source = bytes.toString("utf8");
	const rule = /simp \[String\.toList(?=[,\]])/gu;
	assert.equal(source.match(rule)?.length, module === "IndexedScalar" ? 9 : 6, name);
	return Buffer.from(source.replace(rule, "simp [String.toList_empty"));
}
