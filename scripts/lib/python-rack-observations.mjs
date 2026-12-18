/** @file Python-owned record identity, field-codec rollback, host fault and final-owner observations. */
export const pythonRackOutputs={
	consumer: "installed Python record: identity, aliasing, input validation, exception identity, disposal\n"
	, boundary: '{"callback_type": true, "closed_records": 4, "exception_identity": true, "reads": [5, 0], "rejected": 4, "retained_freed": true, "rollback_freed": true, "wrapped_offset": 2}\n'
};
export const pythonRackChecks={consumer: {closed_records: 5,reads: [4,0],retained_freed: true},boundary: {callback_type: true,closed_records: 4,exception_identity: true,reads: [5,0],rejected: 4,retained_freed: true,rollback_freed: true,wrapped_offset: 2}};
