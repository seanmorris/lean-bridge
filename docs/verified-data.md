# Try verified data types

A journal entry can have all the right fields and still be off by a cent. A Lean package can check that the debits and credits balance before it accepts the entry. The caller supplies the amounts, and Lean supplies the proof.

## Checks in each example

Each example takes nonnegative whole numbers. For the journal and budget examples, the amounts are in cents.

| Input | Required relationship | Result on success |
| --- | --- | --- |
| Journal entry | Debits and credits have the same total. | Total debits |
| Budget split | Shares add up to the budget. | Total allocated |
| Interval | The lower endpoint is at most the upper endpoint. | Width |
| Percentage | The percentage used is at most 100. | Percentage remaining |
| Triple | The list contains exactly three numbers. | Sum of the three numbers |

## A proof that the check is exact

A constructor that rejects every journal entry would never accept an unbalanced one. It would also reject every valid entry. The theorem below covers both directions: the constructor succeeds **if and only if** the totals agree.

```lean
theorem post_accepts (debits : Array Nat) (credits : Array Nat) :
    (mkEntry debits credits).isSome = true ↔ debits.sum = credits.sum := by
  unfold mkEntry
  split <;> simp_all
```

That theorem still allows a constructor that accepts the right entries but replaces the amounts with zeros. Both sides would still balance.

The proof of `mkEntry_preserves` shows that the entry keeps both lists exactly as supplied, including their order. Each of the five examples has a similar proof. A constructor that intentionally sorts a list instead would need a different guarantee.

The entry carries the equality of its totals as a proof field. The following theorem uses it to show that the debit total returned by `post` equals the credit total:

```lean
theorem post_matches_credits (value : Entry) : post value = value.credits.sum :=
  value.balanced
```

This example only checks the amounts. It does not select accounts or write a ledger. The budget example checks a proposed split, leaving the choice of shares to the caller.

## Use this pattern in a library

[Follow an interval from JavaScript into Lean](concepts/dependent-types.md) to see the caller, the checked constructor, and the export configuration. Then [select a constructor for your own record](lean/existing-package.md#export-a-record-with-proof-fields).
