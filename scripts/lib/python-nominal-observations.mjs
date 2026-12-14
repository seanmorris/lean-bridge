/** @file Independently expected original nominal results and strict copied-value boundary refusals. */
export const pythonNominalChecks={
	consumer: {checks: 1225,rejections: 283,rounds: 256,snapshotControls: 9,wordBits: 64}
	, boundary: {aliased_inputs_unchanged: true,big_nat_bits: 131,budget_refusals: 1,constructor_refusals: 2,copied: true,frozen: true,recoveries: 23,typed_refusals: 20}
};
export const pythonNominalOutputs={
	consumer: '{"checks": 1225, "rejections": 283, "rounds": 256, "snapshotControls": 9, "wordBits": 64}\n'
	, boundary: '{"aliased_inputs_unchanged": true, "big_nat_bits": 131, "budget_refusals": 1, "constructor_refusals": 2, "copied": true, "frozen": true, "recoveries": 23, "typed_refusals": 20}\n'
};
