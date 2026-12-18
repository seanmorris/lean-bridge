/** @file Immutable first-attempt WIT producer. */
export const witObjectLane={
	only: "wit-objects"
	, tag: "unified-wit-objects"
	, workflow: "candidate-successor-wit-objects.yml"
	, verifier: "19d471cc83da60246c683ceac8166a69900d787d"
	, artifactProduct: "c601940973e36c37c08b118f29538180f435b2ae"
	, run: 48926938082
	, job: 150479610393
	, title: "Installed successor WIT object, field and effect callers"
	, setup: ["Run actions/setup-node@v6","Install the pinned publisher tools"]
	, execution: "Compare independent builds and relocated clean consumers"
	, uploadStep: "Retain the five exact archives and both independent consumer reports"
	, requireSuccess: true
	, maxMiB: 330
};
export const witObjectUpload={id: 16596441484,bytes: 305303188,digest: "sha256:e2f1cba9393931c4631c52a113b126933b34fcc3479850dba7bed0982a308579"};
export const repairedWitObjectLane={...witObjectLane,tag: "repaired-wit-objects",verifier: "cec8d1b6445b14ef4c79cf5f6711427f8b8063f0",artifactProduct: "f3376a057d6bef9e0a88ea157d7e21c4245dfcf9",run: 49022532526,job: 150787347364};
