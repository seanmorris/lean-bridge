# Type conversion evidence

Inventory 0.109.0. This page records what was tested for the source forms that have a hosted acceptance matrix: checked records, Subtypes, dependent signatures, explicit null and proof erasure. The type conversions table in each language guide links to the matching block here.

Each block states the hosted acceptance for one guide and what remains outside it, then lists the inventory's conversion notes. A note appears once, under the positions it covers. The [type reference](types.md#full-type-surface) gives the conversion rules, and the [audit inventory](../type-surface.v1.json) records commands, source hashes and limitations.

## Node JavaScript, TypeScript, Browser, React, Worker (`javascript-typescript`)

These blocks belong to the [type conversions table](../javascript-typescript.md#type-conversions) of that guide.

### Checked records (`javascript-typescript`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Node JavaScript, TypeScript, Browser, React, Worker in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Node JavaScript, TypeScript, Browser, React, Worker in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Node JavaScript / TypeScript: inputs, results and fields**

- Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101.
- Input constructors validate cross-field predicates or normalize values inside Lean without changing caller input.
- Results expose payload fields, not proofs.
- A standalone result-only package works without any checked input.
- Generic records, other indices and dynamic dependent payloads are not covered.

**Inputs, results and fields**

- Packet is a proof-free object with digit: bigint for Fin 10 and word: bigint for a checked Nat Subtype.
- The selected adapter descends through Array, List, Option, Product, Except, enclosing Holder.packet and the active Choice.packet.value field, applies the exact constructor selected for every public site and nested Word field, and leaves the caller's complete rejected graph unchanged.
- Repeated parameters keep independent constructor choices; later valid calls recover.
- Copied Array and Option results contain the same nested payload objects without proof fields or input-constructor selection.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices stay in authenticated type metadata and are not host fields.
- JavaScript and TypeScript pass proof-free objects: On, Off, EmptyToken, UnicodeToken, ZeroToken and WideToken expose count: bigint; Ab exposes size: bigint; EmptySized exposes data: bigint[].
- The full package checks records indexed by both booleans, "ab", the empty string, "λ🌱", zero and 340282366920938463463374607431768211457 through the exact selected Lean constructors, preserves rejected caller values and recovers on the next valid call.
- Standalone result-only packages return the same proof-free objects without input-constructor metadata.
- Proof-only Witness crosses as an owned JavaScript object with no payload properties and as Readonly<Record<PropertyKey, never>> in TypeScript.
- Token keeps its Unit field, plain empty Marker remains distinct, Option presence, array length and active or inactive Mark branches remain explicit.
- Full packages validate the nullary checked constructor and exact rejection and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- JavaScript and TypeScript pass ordinary record objects.
- Host callbacks returning checked records require withRecovery(callback, value); recovery is validated before callback entry and is never successful output.
- Returned Lean closures apply the selected nested-field and record constructors before their body.

**Browser / React / Worker: inputs, results and fields**

- Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101, using bigint and bigint[] values.
- The selected Lean constructor checks or normalizes each input; constructor rejection identifies the parameter and constructor.
- Calls preserve complete caller inputs, and later valid calls recover.
- Results contain copied payloads without proofs.
- Ordinary and independently reviewed packages, including standalone result-only packages, passed Node, page, React and worker checks in all three browser engines.

### Subtypes (`javascript-typescript`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Node JavaScript, TypeScript, Browser, React, Worker on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Node JavaScript, TypeScript, Browser, React, Worker on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves caller values and later valid calls succeed.
- Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages.

**Node JavaScript / TypeScript: inputs, results and fields**

- In Node, checked fields retain the declared primitive's host representation across all nineteen tested bases: undefined (void in TypeScript) for Unit, boolean for Bool, bigint for UInt64, Int64, Nat and Int, string for String and Char, Uint8Array for ByteArray, and number for the other fixed-width integers, floats and wasm32 machine words.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- JavaScript and TypeScript pass the Subtype's base value without a proof field.
- Host callbacks returning a selected Subtype require withRecovery(callback, value); recovery is validated before callback entry and is never successful output.
- Returned Lean closures apply the selected constructor before their body.

**Browser / React / Worker: inputs, results and fields**

- In browser pages, React and workers, checked fields retain the declared primitive's host representation across all nineteen tested bases: undefined (void in TypeScript) for Unit, boolean for Bool, bigint for UInt64, Int64, Nat and Int, string for String and Char, Uint8Array for ByteArray, and number for the other fixed-width integers, floats and wasm32 machine words.

### Dependent signatures (`javascript-typescript`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Node JavaScript, TypeScript, Browser, React, Worker in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`javascript-typescript`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Node JavaScript, TypeScript, Browser, React, Worker in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- null or T; Option remains a separately tagged none/some value.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`javascript-typescript`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Node JavaScript, TypeScript, Browser, React, Worker in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Native PHP, PHP-Wasm (`php`)

These blocks belong to the [type conversions table](../php.md#type-conversions) of that guide.

### Checked records (`php`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Native PHP, PHP-Wasm in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Native PHP, PHP-Wasm in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Native PHP: inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested final readonly Packet carries a Fin 10 digit and a checked Nat Subtype word as Brick\Math\BigInteger values.
- Generated native PHP adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.

**Inputs, results and fields**

- Holder nests Packet, and ChoicePacket carries it in the active Choice branch.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than PHP fields.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**Native PHP: inputs and results**

- Native PHP uses `Brick\Math\BigInteger` for `count`, `size` and every `EmptySized.data` element.
- Full packages exercise both weak and strict callers, generated constructor-time `ValueError` for negative Nat inputs, unchanged rejected values, recovery and proof-free results; standalone result-only packages expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as a guarded zero-argument readonly PHP class.
- Token retains its null Unit field, Marker remains a distinct readonly class, and Option presence, list length and both Mark branches remain distinct.
- Full Composer packages validate the nullary checked constructor, exact-class failures and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Native PHP: callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record.
- Recovery is checked before callback entry or application execution and is never successful output.
- Returned Lean closures apply the selected record and nested field constructors before their body.

**PHP-Wasm: inputs, results and fields**

- Pass generated record objects with only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101.
- Nat payloads use Brick\Math\BigInteger, including small values; data is a consecutive-key array of BigInteger values.
- Lean runs the constructor selected for each parameter, including normalization.
- Rejection names the parameter and constructor, preserves complete caller inputs, and permits later valid calls.
- Results contain copied payloads without proofs.
- Ordinary, independently reviewed and standalone result-only packages passed weak/strict and startup/lazy Node/Chromium checks on wasm32 PHP 8.4.1.
- The tested PHP-Wasm Packet carries a Fin 10 digit and a checked Nat Subtype word as Brick\Math\BigInteger values.
- Generated PHP-Wasm adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.

**PHP-Wasm: inputs and results**

- PHP-Wasm uses `Brick\Math\BigInteger` for `count`, `size` and every `EmptySized.data` element on wasm32.
- Full packages exercise weak and strict PHP callers in Node and Chromium, exact constructor refusals, unchanged rejected values, recovery and proof-free results; standalone result-only packages expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as a guarded zero-argument readonly PHP class inside wasm32 PHP.
- Token retains its null Unit field, Marker remains a distinct readonly class, and Option presence, array length and both Mark branches remain distinct.
- Full Composer and component packages validate the nullary checked constructor, exact-class failures and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- PHP-Wasm represents the tested proof-backed Booking and Claim as generated readonly PHP objects.
- Window is copied; Claim retains a Ticket owner.
- Borrowed calls preserve the caller, transferred calls validate before moving the owner, and Lean-produced results omit proofs.

**PHP-Wasm: callback inputs and callback results**

- A host callback receives a proof-free generated Claim whose Ticket is borrowed for the call.
- Host replies and explicit recovery values run mkClaim; an invalid explicit recovery rejects before callback entry and is never replaced by automatic recovery.
- Returned Lean closures validate host Claim inputs and project proof-free Claim results.
- Use the generated readonly record class.
- Host callback replies require with_recovery(callback, value); nested fields and the exact selected record constructor validate recovery before callback entry and actual replies after return.
- Returned Lean closures validate host-produced record inputs before their body.
- Resource-bearing Claim values additionally retain the live Ticket owner for the synchronous call.

### Subtypes (`php`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Native PHP on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Native PHP on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs and results**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.

**Native PHP: inputs, results and fields**

- In native PHP, checked nominal values preserve all nineteen tested primitive representations: null for Unit; bool; int for the bounded integers through UInt32 and Int64; Brick\Math\BigInteger for UInt64, Nat, Int and USize; float for Float32 and Float64; string for String and Char; Bytes for ByteArray; and int for 64-bit ISize.
- Fixed-width overflow, invalid Unicode scalars, malformed Bytes, non-finite floats where the contract refuses them, wrong classes and invalid Fin siblings reject before Lean dispatch.

**Inputs, results and fields**

- Generated final readonly classes carry record and active-variant fields without proof fields.
- Each input site retains its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves the complete caller value, including signed zero and embedded NUL data, and later valid calls succeed.
- Copied results project proof-backed payloads without input constructor selections, including standalone result-only packages.

**Native PHP: fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Native PHP: callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery.
- Recovery is validated before application execution and is never successful output.

**Callback inputs and callback results**

- Returned Lean closures validate selected Subtype inputs before invoking their body.

**PHP-Wasm: inputs, results and fields**

- In PHP-Wasm, checked nominal values preserve all nineteen tested primitive representations on wasm32: null for Unit; bool; PHP int for UInt8, UInt16, Int8, Int16, Int32 and ISize; Brick\Math\BigInteger for UInt32, UInt64, Int64, Nat, Int and USize; float for Float32 and Float; string for String and Char; and generated Bytes for ByteArray.
- USize and ISize use 32-bit ranges.
- Fixed-width overflow, wrong host types, invalid Unicode scalars, malformed Bytes, refused non-finite floats and invalid Fin siblings reject before Lean dispatch.
- Recursive Chain values use generated variant classes.
- PHP-Wasm traverses only the active case, checks each present Subtype with the constructor selected for that parameter, checks each Fin 3 digit, preserves shared caller graphs on rejection, and rejects cycles or values deeper than 128 copied levels.
- Results omit proof fields and input constructor choices.

**PHP-Wasm: fields**

- In the tested owned Bundle, PHP-Wasm exposes the refined Int payload as Brick\Math\BigInteger inside the generated Payload and Bundle classes while resource fields retain their generated Ticket owners.
- Borrowed calls validate without consuming the input.
- A transferred call validates the complete refinement tree first, so rejection leaves every resource owner usable; success consumes the original owner and returns a fresh lease.
- Results contain the Int payload but no proof field.

**PHP-Wasm: callback inputs and callback results**

- Wrap a host callback that returns a selected Subtype with the generated with_recovery(callback, value).
- The recovery is validated before callback entry and is never successful output.

### Dependent signatures (`php`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Native PHP, PHP-Wasm in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`php`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Native PHP, PHP-Wasm in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- null or T; Option remains generated None/Some.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`php`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Native PHP, PHP-Wasm in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## C# (`dotnet`)

These blocks belong to the [type conversions table](../consume/dotnet.md#type-conversions) of that guide.

### Checked records (`dotnet`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers C# in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers C# in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Packet is a generated sealed C# record whose Fin 10 Digit and checked Nat Subtype Word are BigInteger values.
- Holder nests Packet, and ChoicePacket carries it in the active Choice branch.
- The generated adapter applies the exact Packet and nested Word constructors selected at each direct, repeated, array, list, option, tuple, result, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields.
- The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads.
- Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results.
- Standalone result-only packages expose the same results without checked-input metadata.
- Proof-only Witness crosses as a nominal, non-null C# record with no application payload.
- Token keeps its generated Unit property, plain empty Marker remains a distinct nominal record, Option presence stays explicit, arrays retain length and independent elements, and active or inactive Mark branches remain distinct.
- Full packages validate nullary checked constructors and exact rejection and recovery.
- Result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record.
- Recovery is checked before callback entry or application execution and is never successful output.
- Returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`dotnet`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers C# on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers C# on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In C#, checked nominal values preserve all nineteen tested primitive representations: Unit, bool, byte, ushort, uint, ulong, sbyte, short, int, long, BigInteger for Nat and Int, float, double, string, byte[], Rune, ulong for USize and long for ISize.
- Generated sealed records and cases carry the record and active-variant fields.
- Each input site retains its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves the complete caller value and later valid calls succeed.
- Copied results project proof-backed payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery.
- Recovery is validated before application execution and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`dotnet`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers C# in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`dotnet`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers C# in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `nullable T; Option<T> remains explicit None/Some`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`dotnet`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers C# in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Java (`java`)

These blocks belong to the [type conversions table](../consume/java.md#type-conversions) of that guide.

### Checked records (`java`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Java in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Java in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as BigInteger values.
- Holder nests Packet, and ChoicePacket carries it in the active Choice branch.
- Generated Java and Kotlin adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, array, list, option, tuple, result, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields.
- The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads.
- Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results.
- Standalone result-only packages expose the same results without checked-input metadata.
- Proof-only Witness crosses as a nominal, non-null JVM object with no application payload: Java exposes a zero-component record and Kotlin a zero-property class.
- Token keeps its generated Unit member, plain empty Marker remains a distinct nominal type, Option presence stays explicit, arrays retain length and independent elements, and active or inactive Mark branches remain distinct.
- Full packages validate nullary checked constructors and exact rejection and recovery.
- Result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record.
- Recovery is checked before callback entry or application execution and is never successful output.
- Returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`java`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Java on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Java on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs and results**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.

**Inputs, results and fields**

- In Java and Kotlin, checked nominal fields preserve all nineteen tested primitive representations with 64-bit machine words: the generated Unit singleton, boolean, int for UInt8 and UInt16, long for UInt32, BigInteger for UInt64, Nat, Int and USize, byte, short, int and long for the signed fixed-width integers, long for ISize, float and double including signed zero, String, byte[] for ByteArray and int Unicode scalars for Char.
- Generated records and sealed variant cases carry the payloads without proof fields; the Lean Pair record is renamed PacketPair to avoid the generated tuple class.
- Host conversions reject out-of-range unsigned values, negative Nat values, surrogate characters, invalid UTF-16 text and null payloads before Lean runs.
- Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record.
- Copied results project existing Lean values without selecting or running an input constructor.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery.
- Recovery is validated before application execution and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`java`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Java in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`java`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Java in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `boxed @Nullable T; Option<T> remains explicit None/Some`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`java`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Java in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Kotlin (`kotlin`)

These blocks belong to the [type conversions table](../consume/kotlin.md#type-conversions) of that guide.

### Checked records (`kotlin`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Kotlin in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Kotlin in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as BigInteger values.
- Holder nests Packet, and ChoicePacket carries it in the active Choice branch.
- Generated Java and Kotlin adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, array, list, option, tuple, result, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields.
- The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads.
- Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results.
- Standalone result-only packages expose the same results without checked-input metadata.
- Proof-only Witness crosses as a nominal, non-null JVM object with no application payload: Java exposes a zero-component record and Kotlin a zero-property class.
- Token keeps its generated Unit member, plain empty Marker remains a distinct nominal type, Option presence stays explicit, arrays retain length and independent elements, and active or inactive Mark branches remain distinct.
- Full packages validate nullary checked constructors and exact rejection and recovery.
- Result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record.
- Recovery is checked before callback entry or application execution and is never successful output.
- Returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`kotlin`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Kotlin on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Kotlin on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs and results**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.

**Inputs, results and fields**

- In Java and Kotlin, checked nominal fields preserve all nineteen tested primitive representations with 64-bit machine words: the generated Unit singleton, boolean, int for UInt8 and UInt16, long for UInt32, BigInteger for UInt64, Nat, Int and USize, byte, short, int and long for the signed fixed-width integers, long for ISize, float and double including signed zero, String, byte[] for ByteArray and int Unicode scalars for Char.
- Generated records and sealed variant cases carry the payloads without proof fields; the Lean Pair record is renamed PacketPair to avoid the generated tuple class.
- Host conversions reject out-of-range unsigned values, negative Nat values, surrogate characters, invalid UTF-16 text and null payloads before Lean runs.
- Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record.
- Copied results project existing Lean values without selecting or running an input constructor.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery.
- Recovery is validated before application execution and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`kotlin`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Kotlin in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`kotlin`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Kotlin in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `T?; Option<T> remains explicit None/Some`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`kotlin`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Kotlin in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Ruby (`ruby`)

These blocks belong to the [type conversions table](../consume/ruby.md#type-conversions) of that guide.

### Checked records (`ruby`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Ruby in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Ruby in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested frozen Ruby Packet carries a Fin 10 digit and a checked Nat Subtype word as exact Integer values.
- Holder nests Packet, and Choice::Packet carries it in the active Choice branch.
- Generated Ruby adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than Ruby record fields.
- Generated frozen records use exact Ruby Integer values for `count`, `size` and every `EmptySized.data` element.
- Full gems exercise exact per-site constructors, negative-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only gems expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as a frozen Ruby exact-class value with a nullary initializer and no fields.
- Token retains its UNIT value, Marker remains a distinct frozen class, nil and Some(Witness) remain distinct, arrays retain length, and Mark keeps its branch.
- Full gems validate exact classes, the nullary constructor and recovery; result-only gems project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning checked records.
- Recovery is validated before callback entry and is never successful output.
- Lean-produced callback arguments carry only record payload fields; returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`ruby`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Ruby on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Ruby on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In Ruby, checked nominal fields preserve all nineteen tested primitive representations: the generated Unit singleton, true or false, Integer for every fixed-width integer and native machine word, Float for Float32 and Float, UTF-8 String for String and Char, and binary String for ByteArray.
- Generated frozen keyword-initialized classes carry record and active-variant fields.
- Each input site retains its selected checked constructor and accepted normalization.
- Rejection preserves the complete caller value and later valid calls succeed.
- Copied results project proof-backed payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning selected Subtypes.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`ruby`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Ruby in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`ruby`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Ruby in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- nil or T; Option remains generated None_/Some.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`ruby`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Ruby in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Perl (`perl`)

These blocks belong to the [type conversions table](../consume/perl.md#type-conversions) of that guide.

### Checked records (`perl`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Perl in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Perl in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass generated record objects containing Math::BigInt values and plain array references, without proofs.
- Lean runs the selected constructor for each input; it may normalize accepted data, or reject with the parameter and constructor name while preserving caller values.
- Results contain independent copied payload fields with proofs erased.
- Ordinary and reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as Math::BigInt values.
- Holder nests Packet, and Choice::Packet carries it in the active Choice branch.
- Generated Perl adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than Perl fields.
- Generated blessed records use `Math::BigInt` for `count`, `size` and every `EmptySized.data` element.
- Full packages exercise exact per-site constructors, negative-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only packages expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as an exact blessed Perl class backed by a plain empty hash.
- Token retains its Unit value, Marker remains a distinct blessed class, undef stays distinct from a present Witness, arrays retain length, and Mark keeps its branch.
- Full CPAN packages validate exact classes across four ABI interpreters, the nullary constructor and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- Perl passes generated record objects and uses Runtime::Callback recovery for host callbacks returning checked records.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures apply nested-field constructors before the enclosing record constructor.

### Subtypes (`perl`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Perl on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Perl on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In Perl, checked fields retain the declared primitive's host representation across all nineteen tested bases: undef for Unit, the generated native boolean for Bool, IV or UV scalars for fixed-width integers and native machine words, Math::BigInt for Nat and Int, NV scalars for Float32 and Float, and strings for String, Char and ByteArray.
- Generated blessed wrappers carry the record and variant fields.
- Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves caller values and later valid calls succeed.
- Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Use Runtime::Callback->new(code => $callback, recovery => $value) for a host callback with a checked result.
- Lean checks the recovery before the callback can run and checks every returned value; the recovery is never successful output.
- Returned Lean closures validate checked inputs before invoking their body.

### Dependent signatures (`perl`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Perl in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`perl`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Perl in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- undef or T; Option remains generated None/Some.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`perl`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Perl in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Python (`python`)

These blocks belong to the [type conversions table](../consume/python.md#type-conversions) of that guide.

### Checked records (`python`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Python in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Python in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested frozen Packet dataclass carries a Fin 10 digit and a checked Nat Subtype word as exact Python int values.
- Holder nests Packet, and ChoicePacket carries it in the active Choice branch.
- Generated Python adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than Python dataclass fields.
- Generated frozen records use exact Python int values for `count`, `size` and every `EmptySized.data` element.
- Full wheels exercise exact per-site constructors, negative-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only wheels expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as a frozen, slotted Python dataclass with no fields.
- Token retains tag: None, Marker remains a distinct frozen dataclass, Some(Witness()) stays distinct from None, and sequences retain their length and Mark branch.
- Full wheels validate exact classes, the nullary constructor and recovery; result-only wheels project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning checked records.
- Recovery is validated before callback entry and is never successful output.
- Lean-produced callback arguments carry only record payload fields; returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`python`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Python on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Python on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In Python, checked fields retain the declared primitive's host representation across all nineteen tested bases: None for Unit, bool for Bool, int for every integer and native machine word, float for Float32 and Float, str for String and Char, and bytes for ByteArray.
- Generated frozen dataclasses carry the record and variant fields.
- Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves caller values and later valid calls succeed.
- Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning selected Subtypes.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`python`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Python in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`python`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Python in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- None or T; Option remains generated None_/Some.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`python`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Python in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## Rust (`rust`)

These blocks belong to the [type conversions table](../consume/rust.md#type-conversions) of that guide.

### Checked records (`rust`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers Rust in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers Rust in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Rust Packet carries a Fin 10 digit and a checked Nat Subtype word as num_bigint::BigUint values.
- Holder nests Packet, and Choice::Packet carries it in the active Choice branch.
- Generated Rust adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, tuple, Result, Holder and Choice input site.
- Rejected calls preserve the complete caller graph and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than Rust record fields.
- Generated structs use BigUint for Nat payloads such as `count`, `size` and every `EmptySized.data` element.
- Full crates exercise exact per-site constructors, unchanged rejected values, recovery and proof-free results; standalone result-only crates expose the same copied records without checked-input metadata.
- Proof-only Witness crosses as a nominal empty Rust struct with no application payload.
- Token keeps its generated Unit field, plain empty Marker remains a distinct nominal struct, Option presence stays explicit, vectors retain length and independent elements, and active or inactive Mark branches remain distinct.
- Full crates validate nullary checked constructors and exact rejection and recovery.
- Result-only crates project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning checked records.
- Recovery is validated before callback entry and is never successful output.
- Lean-produced callback arguments carry only record payload fields; returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`rust`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers Rust on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers Rust on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In Rust, checked nominal values preserve all nineteen tested primitive representations: `()`, `bool`, matching fixed-width integers, `BigUint` for `Nat`, `BigInt` for `Int`, `f32`, `f64`, `String`, `Vec<u8>`, `char`, `u64` for `USize` and `i64` for `ISize`.
- Generated structs and enums carry owned record and active-variant fields; input functions borrow those aggregate values.
- Each input site retains its selected checked constructor and accepted normalization.
- Rejection preserves the complete caller value and later valid calls succeed.
- Copied results project proof-backed payloads without proof fields or input constructor selections, including standalone result-only crates.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Python, Ruby and Rust require with_recovery(callback, value) for host callbacks returning selected Subtypes.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`rust`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers Rust in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`rust`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers Rust in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `Option<T>; source HostNull and Option remain separate nested layers`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`rust`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers Rust in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## C (`c`)

These blocks belong to the [type conversions table](../consume/c.md#type-conversions) of that guide.

### Checked records (`c`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers C in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers C in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101.
- Input constructors validate cross-field predicates or normalize values inside Lean without changing caller input.
- Results expose payload fields, not proofs.
- A standalone result-only package works without any checked input.
- The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as ordinary GMP integers in C and cpp_int values in C++.
- The generated adapter applies the exact constructor selected for Packet and its nested Word field through direct and repeated parameters, Array, List, Option, Product, Except, Holder.packet and the active Choice.packet.value branch.
- C callers initialize and clear generated records and owning results; C++ callers use Packet values, vectors, optionals, products, results, Holder and Choice.
- Rejected inputs leave the complete caller graph and existing C output unchanged, and later valid calls recover.
- Array and Option results contain proof-free Packet payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields.
- The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads.
- Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results.
- Standalone result-only packages expose the same results without checked-input metadata.
- Proof-only Witness crosses as a nominal empty carrier; C uses one non-semantic uint8_t storage byte solely to give the structure a legal nonzero size, while C++ uses an empty structure.
- Token keeps its Unit field, plain empty Marker remains an ordinary empty record, and Option presence, arrays, and the active or inactive Mark branches remain distinct.
- Full packages validate nullary checked constructors and exact rejection and recovery.
- Result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- C uses generated checked-record structs and callback recovery pointers; C++ uses generated value types and with_recovery.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures apply nested-field constructors before the enclosing record constructor.

### Subtypes (`c`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers C on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers C on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In C/C++, checked fields retain the declared primitive's public host type across all nineteen tested bases.
- C structs use fixed-width scalars, GMP integers and length-aware string/byte spans with explicit ownership; C++ values use fixed-width scalars, boost::multiprecision::cpp_int, std::string and std::vector<uint8_t>.
- Unit, Bool, Char, floats and native words keep their ordinary generated representations.
- Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves caller values and later valid calls succeed.
- C also preserves existing output payloads, tags and ownership on rejection.
- Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Host callback results require the generated typed recovery descriptor in C or with_recovery in C++; the recovery is checked before invocation and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`c`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers C in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`c`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers C in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- typed { has_value, value } carrier; Option remains a separate nested carrier.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`c`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers C in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## C++ (`cpp`)

These blocks belong to the [type conversions table](../consume/cpp.md#type-conversions) of that guide.

### Checked records (`cpp`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers C++ in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers C++ in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass only payload fields: Interval {lo, hi}, Triple {data} for Sized 3, and Percent {value} for Bounded 0 101.
- Input constructors validate cross-field predicates or normalize values inside Lean without changing caller input.
- Results expose payload fields, not proofs.
- A standalone result-only package works without any checked input.
- The tested Packet carries a Fin 10 digit and a checked Nat Subtype word as ordinary GMP integers in C and cpp_int values in C++.
- The generated adapter applies the exact constructor selected for Packet and its nested Word field through direct and repeated parameters, Array, List, Option, Product, Except, Holder.packet and the active Choice.packet.value branch.
- C callers initialize and clear generated records and owning results; C++ callers use Packet values, vectors, optionals, products, results, Holder and Choice.
- Rejected inputs leave the complete caller graph and existing C output unchanged, and later valid calls recover.
- Array and Option results contain proof-free Packet payloads without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated type metadata rather than host fields.
- The generated C/GMP, C++ multiprecision, C# BigInteger, Java BigInteger and Kotlin BigInteger records expose only proof-free payloads.
- Full packages validate all eight indexed inputs through the exact selected Lean constructors, preserve rejected caller values, recover on the next valid call and return all eight proof-free results.
- Standalone result-only packages expose the same results without checked-input metadata.
- Proof-only Witness crosses as a nominal empty carrier; C uses one non-semantic uint8_t storage byte solely to give the structure a legal nonzero size, while C++ uses an empty structure.
- Token keeps its Unit field, plain empty Marker remains an ordinary empty record, and Option presence, arrays, and the active or inactive Mark branches remain distinct.
- Full packages validate nullary checked constructors and exact rejection and recovery.
- Result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- C uses generated checked-record structs and callback recovery pointers; C++ uses generated value types and with_recovery.
- Recovery is validated before callback entry and is never successful output.
- Returned Lean closures apply nested-field constructors before the enclosing record constructor.

### Subtypes (`cpp`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers C++ on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers C++ on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs, results and fields**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.
- In C/C++, checked fields retain the declared primitive's public host type across all nineteen tested bases.
- C structs use fixed-width scalars, GMP integers and length-aware string/byte spans with explicit ownership; C++ values use fixed-width scalars, boost::multiprecision::cpp_int, std::string and std::vector<uint8_t>.
- Unit, Bool, Char, floats and native words keep their ordinary generated representations.
- Each input site keeps its selected checked constructor and accepted normalization; only the active variant branch is checked.
- Rejection preserves caller values and later valid calls succeed.
- C also preserves existing output payloads, tags and ownership on rejection.
- Copied results project existing Lean payloads without proof fields or input constructor selections, including standalone result-only packages.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- Host callback results require the generated typed recovery descriptor in C or with_recovery in C++; the recovery is checked before invocation and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`cpp`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers C++ in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`cpp`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers C++ in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `std::optional<T>; source HostNull and Option remain separate nested layers`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`cpp`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers C++ in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.

## WIT/WASI (`wit-wasi`)

These blocks belong to the [type conversions table](../consume/wit-wasi.md#type-conversions) of that guide.

### Checked records (`wit-wasi`)

[Hosted zero-payload checked-record acceptance](../evidence/zero-payload-checked-record-matrix-closure-20261022.md) covers WIT/WASI in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The tested copied parameters and results distinguish proof-only Witness, Unit-bearing Token, plain empty Marker, Option presence, arrays and both Mark branches. Fields, callback positions, owned positions and other zero-payload shapes remain outside this evidence.

[Hosted dependent checked-record acceptance](../evidence/dependent-checked-record-promotion.md) covers WIT/WASI in all four ordinary/reviewed full/result-only package routes from the independently retained host archives that name those profiles. The proof-free host value carries the tested runtime bound and bounded value. Full packages validate inputs with the selected dependent constructor before Lean execution; standalone result-only packages expose Lean-produced values without checked-input metadata. Fields, callbacks, owned positions, other dependent field kinds, nested or recursive dependent records and open or opaque indices remain outside this evidence.

**Inputs, results and fields**

- Pass the generated record's runtime payload fields, without proof values.
- The selected Lean constructor checks each input and may normalize it; rejection identifies the parameter and constructor and preserves caller data.
- Results contain copied payload fields with proofs erased.
- Both ordinary and independently reviewed packages, including standalone result-only packages, passed installed checks.
- The tested Component Model Packet is a WIT record whose Fin 10 digit and checked Nat Subtype word are canonical `list<u32>` limbs.
- A Holder record nests Packet, and the packet case of Choice carries it in its active branch.
- Generated WIT adapters apply the exact Packet and nested Word constructors selected at each direct, repeated, Array, List, Option, Product, Except, Holder and Choice input site.
- Rejected calls preserve the complete caller value tree and output sentinel, and later valid calls recover.
- Packet arrays and options returned by Lean contain proof-free WIT records without input-constructor selections.
- The tested Span, Ticket and Stamped inheritance chain remains a chain of nested parent subobjects rather than flattened fields.
- Generated adapters preserve the parent aliases and public nominal identities, erase the ordered, linked and stamped proof fields, apply the exact per-site Span, Word, Ticket and Stamped constructors in dependency order, retain independent choices for repeated parameters, check the nested Fin 8 mark, preserve rejected caller values and recover on the next valid call.
- Full packages check inputs and proof-free results; result-only packages project the same inherited payloads without input-constructor metadata.
- The tested checked-record graphs preserve nominal identity through a self-recursive Packet and a mutually recursive Envelope ↔ Step pair, including aliases, Array and Option wrappers, active variant branches, exact Nat Subtype constructors and Fin 3 fields.
- Generated adapters validate every selected input site in dependency order, erase proof fields, expose constructor-free copied results, preserve rejected caller graphs and recover on the next valid call.

**Inputs and results**

- Closed Bool, String and Nat indices remain authenticated metadata rather than WIT record fields.
- Generated records expose Nat payloads such as `count`, `size` and every `EmptySized.data` element as exact little-endian `list<u32>` limbs.
- Full components exercise exact per-site constructors, malformed-Nat host refusal, unchanged rejected values, recovery and proof-free results; standalone result-only components expose the same copied records without checked-input metadata.
- Proof-only Witness follows the generator's WIT empty-carrier convention as enum witness { empty }; this is a representation choice, not a Lean semantic distinction.
- Token remains record token { tag: unit }, Marker uses its own empty enum, option presence, list length and Mark branches remain explicit.
- Full component packages validate the nullary checked constructor and recovery; result-only packages project Lean-produced proof-erased values without input-constructor metadata.
- The proof-free host value carries bound and below as payload fields.
- Full packages validate each host input through the selected DependentRecords.mkDependent constructor, which rejects below >= bound before Lean code runs, preserve rejected caller values and return the exact proof-free result.
- Standalone result-only packages expose Lean-produced results without checked-input metadata.

**All audited positions**

- Independent owned checked-record acceptance adds the acyclic Booking/Window and Ticket/Claim forms only.
- Host-produced inputs use the selected mkWindow or mkClaim before ownership transfer or Lean entry; Lean-produced values omit proofs.
- Full packages also check synchronous host replies and returned-closure inputs, preserve rejected caller values and recover on later valid calls.
- Standalone result-only packages expose Claim results without input-constructor, transfer or callback metadata.
- Earlier composition limits still apply to those earlier fixtures.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration owns a copied recovery record.
- Recovery is checked before callback entry or application execution and is never successful output.
- Returned Lean closures apply the selected record and nested field constructors before their body.

### Subtypes (`wit-wasi`)

[Hosted synchronous callback Subtype acceptance](../evidence/callback-subtype-promotion-20261022.md) covers WIT/WASI on ordinary-source and reviewed-IR packages. A selected Subtype produced by Lean crosses as its proof-erased base value. A host callback reply uses the generated exact typed recovery wrapper, and a returned Lean closure checks its selected Subtype input before entering the closure body. Missing or invalid recovery prevents callback entry, preserves caller values and does not prevent a later valid call. Retained or asynchronous callbacks, arbitrary predicates, checked-record or owned callback positions, recursive or generic refined payloads, dispatch cost and peak memory remain outside this evidence.

[Hosted owned Subtype acceptance](../evidence/owned-subtype-promotion-20261023.md) covers WIT/WASI on ordinary-source and reviewed-IR packages. The tested acyclic Bundle carries one selected Nat Subtype field beside explicit resource identities. Its constructor validates host input before a successful ownership transfer; rejection leaves ownership with the caller. Leased or retained results preserve their owner lifetime, explicit close or release performs cleanup, and later valid calls recover. Recursive owned graphs, owned checked-record fields, owned callback positions, arbitrary predicates, dispatch cost and peak memory remain outside this evidence. PHP-Wasm keeps its separately audited owned-Subtype boundary.

**Inputs and results**

- Pass the primitive base value, including inside Array, List, Option, Prod and Except containers using their generated host representations.
- Each present Subtype leaf uses the selected checked Lean constructor; accepted normalization reaches the export.
- A rejected leaf fails the call without changing the input; later valid calls still work.
- Results expose the proof-backed base values.
- Transparent aliases and the tested closed List specialization keep their constructor choices.

**Inputs, results and fields**

- In WIT, checked nominal values preserve all nineteen tested primitive representations through the Component Model adapter and its 64-bit native Lean host: the unit enum for Unit; bool; u8, u16, u32 and u64; s8, s16, s32 and s64; exact little-endian `list<u32>` limbs for Nat; a record of sign and limbs for Int; f32 and f64 including signed zero; string with embedded NUL; `list<u8>` for ByteArray; char as a Unicode scalar; and u64/s64 for USize/ISize.
- Each input site keeps its selected checked constructor, including distinct normalizing choices for the same record, fixed-width wrapping, float negation, text and byte extension and the tested character replacement.
- The host rejects wrong kinds, malformed fields, non-canonical limbs, negative zero, surrogates and invalid UTF-8 before Lean runs.
- Rejected refinements leave caller values unchanged; a later valid call succeeds.
- Copied results project existing Lean values and require no input constructor selection.

**Fields**

- GenericNat is the concrete GenericCarrier Nat alias: its value field crosses without a proof, each named specialization retains its selected plusOne or plusTwo constructor, and copied results carry no constructor.
- In the tested acyclic owned Bundle, the selected constructor validates the checked field before a successful transferred-input handoff; rejection leaves ownership unchanged, and later valid calls recover.

**Callback inputs and callback results**

- .NET and JVM use generated WithRecovery values; native PHP uses with_recovery(callback, value); WIT typed registration takes an owned copied recovery.
- Recovery is validated before application execution and is never successful output.
- Returned Lean closures validate selected Subtype inputs before invoking their body.

### Dependent signatures (`wit-wasi`)

[Complete hosted dependent-signature acceptance](../evidence/dependent-signatures-hosted-20261028/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. The tested declaration takes an explicit `Nat` bound followed by `Fin bound`; the host passes both through its ordinary Nat representation, and the generated adapter rejects a value at or above the live earlier bound before Lean entry. The retained matrix covers this direct copied parameter dependency only. Dependent results, fields, callbacks, owned values, later or non-Nat bounds, arbitrary index expressions, and open dependent structures remain outside this evidence.

**All audited positions**

- Pass the bound and Fin payload through the profile's ordinary Nat representation.
- The adapter enforces payload < the live earlier bound before Lean entry; no proof value crosses the host boundary.

### Explicit null (`wit-wasi`)

[Complete hosted HostNull acceptance](../evidence/host-null-complete-20261029/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. `HostNull.null` uses the target's declared null carrier; `HostNull.value x` carries `x` directly. This rule applies only to explicit `HostNull`: `Option.none`, `Unit`, erased proofs, and omitted or default arguments retain separate representations. The retained matrix exercises parameters, results, record fields, and synchronous callback parameters and results. Owned or asynchronous values and generic or dependent HostNull combinations remain outside this evidence.

**All audited positions**

- `WIT option<T>; source HostNull and Option remain separate nested layers`.
- Only the declared HostNull null constructor uses the nullable branch; source Option, Unit, erased proofs and omitted/default arguments retain their own representations.

### Proof erasure (`wit-wasi`)

[Complete hosted direct proof-erasure acceptance](../evidence/direct-proof-erasure-hosted-20261030/index.json) covers WIT/WASI in installed ordinary-source and independently reviewed packages. Proof-only parameters, fields, callback arguments and callback results occupy no host slot; public signatures omit them. A declaration whose runtime result is itself a proof is refused instead of being represented by null, Unit, a default or fabricated evidence. Lean metadata retains theorem identity and assumptions, while runtime payloads and refinement checks remain intact. The retained matrix covers exactly these six direct positions; proof-bearing data structures, dependent runtime payloads and propositions that require host evidence keep their separate contracts.

**All audited positions**

- Proof-only parameters, fields and synchronous callback positions consume no host storage; public signatures omit them, and proof-valued exports are rejected rather than represented by null, Unit, defaults or fabricated proofs.
