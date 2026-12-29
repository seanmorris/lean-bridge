import L4YAML.Parser.Composition
import L4YAML.Output.Dump
import L4YAML.Output.Emitter
import L4YAML.Schema.Schema

/-! Read YAML the caller did not write, with L4YAML's token parser and fixed limits.
The wrapper adds the limits, the handling of aliases, the typed result, and a scanner loop proved
equal to L4YAML's. The scanning functions, parser, emitters, and scalar rules are L4YAML's. -/

namespace Yaml
open L4YAML

/-- Largest input read, in UTF-8 bytes. Also the most scalar text a stream may hold once each
alias is replaced by a copy of its anchor. Scanning a quarter of a megabyte of comments or of one
long scalar takes well under a second in the browsers measured. -/
def maxBytes : Nat := 262144

/-- Most tokens read. It keeps a single collection near 2,000 items, because L4YAML's anchor,
alias, and writer functions make one nested call for each item of a collection and a browser
worker's call stack is short: in a warmed-up Chromium worker a list overflowed it above about
3,750 items. A list of 2,046 items is 4,096 tokens. -/
def maxTokens : Nat := 4096

/-- Deepest nesting of sequences and mappings read. Lean Bridge copies a typed result at most
128 levels deep, and a mapping level takes three of them. -/
def maxDepth : Nat := 32

/-- Most values a stream may hold once each alias is replaced by a copy of its anchor. The same
call-stack bound as `maxTokens`, applied after aliases are counted. -/
def maxNodes : Nat := 2048

/-!
## Releasing the scanner state before dispatch

Version 0.7.0 checks both the previous and current states after preprocessing.
Once those checks finish, the dispatch functions can still hand the state back
with a flag so the next function can append to the token array in place.
`value` reads the fields needed after the append ahead of time.
-/
namespace Loop
open L4YAML.Scanner

/-- `scanNextToken_dispatchStructural`, with the state handed back when it does not apply. -/
def structural (s : ScannerState) (c : Char) : Except ScanError (ScannerState × Bool) := do
  if s.inFlow && s.currentIndent >= 0 && (s.col : Int) <= s.currentIndent then
    return ← .error (.underIndentedFlowContent s.line s.col)
  if s.col == 0 && s.inFlow && (atDocumentStart s || atDocumentEnd s) then
    return ← .error (.documentMarkerInFlow s.line)
  if s.col == 0 && atDocumentStart s then return (scanDocumentStart s, true)
  if s.col == 0 && atDocumentEnd s then
    let s' ← scanDocumentEnd s
    return (s', true)
  if c == '%' && s.col == 0 then
    let s' ← scanDirective s
    return (s', true)
  return (s, false)

/-- `scanNextToken_dispatchFlowIndicators`, with the state handed back when it does not apply. -/
def flow (s : ScannerState) (c : Char) : Except ScanError (ScannerState × Bool) := do
  scanNextToken_checkFlowAdjacency s c
  if c == '[' then return (scanFlowSequenceStart s, true)
  if c == ']' then
    if s.flowLevel == 0 then return ← .error (.flowEndOutsideFlow ']' s.line s.col)
    if s.flowStack.back? != some true then return ← .error (.mismatchedFlowClose ']' s.line s.col)
    let s' := scanFlowSequenceEnd s
    validateFlowClose s'
    return (s', true)
  if c == '{' then return (scanFlowMappingStart s, true)
  if c == '}' then
    if s.flowLevel == 0 then return ← .error (.flowEndOutsideFlow '}' s.line s.col)
    if s.flowStack.back? != some false then return ← .error (.mismatchedFlowClose '}' s.line s.col)
    let s' := scanFlowMappingEnd s
    validateFlowClose s'
    return (s', true)
  if c == ',' then
    if s.flowLevel == 0 then return ← .error (.flowEndOutsideFlow ',' s.line s.col)
    let s' ← scanFlowEntry s
    return (s', true)
  return (s, false)

/-- Capture the pending key and its position before appending the value token. -/
def value (s : ScannerState) : Except ScanError ScannerState := do
  let col : Int := s.col
  let line := s.line
  let inFlow := s.inFlow
  let indent := s.currentIndent
  let cleared := scanValueClearKey s
  scanValueValidate cleared
  scanValueIndentTabCheck cleared
  let keyLine := cleared.explicitKeyLine
  let keyCol := cleared.explicitKeyCol
  let explicit := keyLine.isSome && !cleared.simpleKey.possible && (inFlow || col == keyCol)
  let survives := scanValueKeySurvives s cleared
  let advanced := ((scanValuePrepare cleared).emit .value).advance
  scanValueTabCheck col indent advanced
  let implicitLine := if inFlow || explicit then advanced.implicitValueLine else some line
  let settled : Array (Option Nat) × Option Nat × Int :=
    if inFlow then (advanced.pendingKeys, none, -1)
    else if survives then (advanced.pendingKeys, keyLine, if keyLine.isSome then keyCol else -1)
    else PendingKeys.close advanced.indentColumns advanced.pendingKeys keyCol
  .ok { advanced with
    simpleKeyAllowed := true
    explicitKeyLine := settled.2.1
    explicitKeyCol := settled.2.2
    pendingKeys := settled.1
    implicitValueLine := implicitLine }

/-- `scanNextToken_dispatchBlockIndicators`, with the state handed back when it does not apply. -/
def block (s : ScannerState) (c : Char) : Except ScanError (ScannerState × Bool) := do
  if c == '-' && !s.inFlow && isBlockEntryCandidate s then
    let s' ← scanBlockEntry s
    return (s', true)
  if c == '?' && isKeyCandidate s && flowKeyPredecessorOk s && flowKeyFollowerOk s then
    let s' ← scanKey s
    return (s', true)
  if c == ':' && isValueCandidate s then
    let s' ← value s
    return (s', true)
  return (s, false)

/-- The first content of a document closes its directives. -/
def openDocument (s : ScannerState) : ScannerState :=
  if s.allowDirectives then
    { s with allowDirectives := false, documentEverStarted := true }
  else s

/-- What `scanNextToken` does with the character that preprocessing found. -/
def dispatch (s : ScannerState) (c : Char) : Except ScanError ScannerState :=
  match structural s c with
  | .error e => .error e
  | .ok (s, true) => .ok s
  | .ok (s, false) =>
    match scanNextToken_checkNoPendingDirectives s with
    | .error e => .error e
    | .ok _ =>
      match scanNextToken_checkBareDocument s with
      | .error e => .error e
      | .ok _ =>
        let s := openDocument s
        match flow s c with
        | .error e => .error e
        | .ok (s, true) => .ok s
        | .ok (s, false) =>
          match block s c with
          | .error e => .error e
          | .ok (s, true) => .ok s
          | .ok (s, false) =>
            match scanNextToken_checkAdjacentValue s c with
            | .error e => .error e
            | .ok _ => scanNextToken_dispatchContent s c

/-- `scanNextToken`. The flag is `false` when the input has ended. -/
def step (s : ScannerState) : Except ScanError (ScannerState × Bool) :=
  match scanNextToken_preprocess s with
  | .error e => .error e
  | .ok none => .ok (s, false)
  | .ok (some (t, c)) => do
    scanNextToken_checkDanglingNode s t
    scanNextToken_checkFlowValueIndent s t
    let next ← dispatch t c
    return (next, true)

/-- `L4YAML.Scanner.scanLoop`, proved equal to it in `run_eq`. -/
def run (s : ScannerState) (fuel : Nat) : Except ScanError (Array (Positioned YamlToken)) :=
  match fuel with
  | 0 => .error (.fuelExhausted s.line s.col)
  | fuel + 1 =>
    match step s with
    | .error e => .error e
    | .ok (s, false) =>
      if s.flowLevel > 0 then
        .error (.unterminatedFlowCollection '[' s.line)
      else if s.directivesPresent then
        .error (.directiveWithoutDocument s.line)
      else
        match scanLoop_checkDanglingNode s with
        | .error e => .error e
        | .ok _ =>
        match scanLoop_checkFlowValueIndent s with
        | .error e => .error e
        | .ok _ =>
        let final := unwindIndents s (-1)
        let final := final.emit .streamEnd
        .ok final.tokens
    | .ok (s, true) => run s fuel

/-! ## Equality with L4YAML's loop -/

theorem structural_eq (s : ScannerState) (c : Char) :
    structural s c = match scanNextToken_dispatchStructural s c with
      | .error e => .error e
      | .ok none => .ok (s, false)
      | .ok (some t) => .ok (t, true) := by
  unfold structural scanNextToken_dispatchStructural
  simp only [bind, Except.bind, pure, Except.pure]
  repeat' split
  all_goals (first | rfl | simp_all)

theorem flow_eq (s : ScannerState) (c : Char) :
    flow s c = match scanNextToken_dispatchFlowIndicators s c with
      | .error e => .error e
      | .ok none => .ok (s, false)
      | .ok (some t) => .ok (t, true) := by
  unfold flow scanNextToken_dispatchFlowIndicators
  simp only [bind, Except.bind, pure, Except.pure]
  repeat' split
  all_goals (first | rfl | simp_all)

theorem value_eq (s : ScannerState) : value s = scanValue s := by
  rfl

theorem block_eq (s : ScannerState) (c : Char) :
    block s c = match scanNextToken_dispatchBlockIndicators s c with
      | .error e => .error e
      | .ok none => .ok (s, false)
      | .ok (some t) => .ok (t, true) := by
  unfold block scanNextToken_dispatchBlockIndicators
  simp only [bind, Except.bind, pure, Except.pure, value_eq]
  repeat' split
  all_goals (first | rfl | simp_all)

/-- The part of L4YAML's `scanNextToken` that follows preprocessing, written out once. -/
def upstreamTail (t : ScannerState) (c : Char) : Except ScanError (Option ScannerState) := do
  match ← scanNextToken_dispatchStructural t c with
  | some s' => return some s'
  | none =>
    scanNextToken_checkNoPendingDirectives t
    scanNextToken_checkBareDocument t
    let u := openDocument t
    match ← scanNextToken_dispatchFlowIndicators u c with
    | some s' => return some s'
    | none =>
      match ← scanNextToken_dispatchBlockIndicators u c with
      | some s' => return some s'
      | none =>
        scanNextToken_checkAdjacentValue u c
        let s' ← scanNextToken_dispatchContent u c
        return some s'

theorem scanNextToken_up (s : ScannerState) :
    scanNextToken s = (do
      match ← scanNextToken_preprocess s with
      | none => return none
      | some (t, c) =>
        scanNextToken_checkDanglingNode s t
        scanNextToken_checkFlowValueIndent s t
        upstreamTail t c) := by
  unfold scanNextToken upstreamTail openDocument
  rfl

theorem tail_eq (t : ScannerState) (c : Char) :
    upstreamTail t c = match dispatch t c with
      | .error e => .error e
      | .ok u => .ok (some u) := by
  unfold upstreamTail dispatch
  simp only [bind, Except.bind, pure, Except.pure, structural_eq, flow_eq, block_eq]
  cases scanNextToken_dispatchStructural t c with
  | error e => rfl
  | ok o =>
    cases o with
    | some u => rfl
    | none =>
      dsimp only
      cases scanNextToken_checkNoPendingDirectives t with
      | error e => rfl
      | ok x =>
        dsimp only
        cases scanNextToken_checkBareDocument t with
        | error e => rfl
        | ok y =>
          dsimp only
          cases scanNextToken_dispatchFlowIndicators (openDocument t) c with
          | error e => rfl
          | ok o =>
            cases o with
            | some u => rfl
            | none =>
              dsimp only
              cases scanNextToken_dispatchBlockIndicators (openDocument t) c with
              | error e => rfl
              | ok o =>
                cases o with
                | some u => rfl
                | none =>
                  dsimp only
                  cases scanNextToken_checkAdjacentValue (openDocument t) c with
                  | error e => rfl
                  | ok _ =>
                    dsimp only
                    cases scanNextToken_dispatchContent (openDocument t) c <;> rfl

theorem step_eq (s : ScannerState) :
    step s = match scanNextToken s with
      | .error e => .error e
      | .ok none => .ok (s, false)
      | .ok (some t) => .ok (t, true) := by
  unfold step
  rw [scanNextToken_up]
  cases scanNextToken_preprocess s with
  | error e => rfl
  | ok o =>
    cases o with
    | none => rfl
    | some p =>
      obtain ⟨t, c⟩ := p
      simp only [bind, Except.bind, pure, Except.pure, tail_eq]
      cases scanNextToken_checkDanglingNode s t with
      | error e => rfl
      | ok _ =>
        dsimp only
        cases scanNextToken_checkFlowValueIndent s t with
        | error e => rfl
        | ok _ =>
          dsimp only
          cases dispatch t c <;> rfl

/-- The loop above computes exactly what L4YAML's `scanLoop` computes, for every state and fuel. -/
theorem run_eq (fuel : Nat) : ∀ s : ScannerState, run s fuel = L4YAML.Scanner.scanLoop s fuel := by
  induction fuel with
  | zero =>
    intro s
    unfold run L4YAML.Scanner.scanLoop
    rfl
  | succ n ih =>
    intro s
    unfold run L4YAML.Scanner.scanLoop
    rw [step_eq]
    cases h : scanNextToken s with
    | error e => rfl
    | ok o =>
      cases o with
      | none => rfl
      | some t => exact ih t

end Loop

/-- L4YAML's `Scanner.scan`, with `Loop.run` as its loop. -/
def scanAll (input : String) : Except ScanError (Array (Positioned YamlToken)) :=
  let s := Scanner.ScannerState.mk' input
  let s := s.emit .streamStart
  let s := match s.peek? with
    | some '\uFEFF' => s.consumeBOM
    | _ => s
  let fuel := input.utf8ByteSize + 1
  Loop.run s (fuel * 4)

theorem scanAll_eq (input : String) : scanAll input = Scanner.scan input := by
  unfold scanAll Scanner.scan
  exact Loop.run_eq _ _

/-- L4YAML's `parseYaml`, with `Loop.run` as the scanner's loop. -/
def parseText (input : String) : Except ScanError (Array YamlDocument) :=
  match scanAll input with
  | .ok tokens =>
    match TokenParser.parseStream (tokens.filter fun t => t.val != .placeholder) with
    | .ok docs => .ok (docs.map YamlDocument.compose)
    | .error e => .error e
  | .error e => .error e

/-- `parseText` returns what L4YAML's `parseYaml` returns, for every input. -/
theorem parseText_eq (input : String) : parseText input = TokenParser.parseYaml input := by
  unfold parseText TokenParser.parseYaml TokenParser.parseYamlRaw Scanner.scanFiltered
  rw [scanAll_eq]
  cases Scanner.scan input with
  | error e => rfl
  | ok tokens => cases TokenParser.parseStream (tokens.filter fun t => t.val != .placeholder) <;> rfl

/-- Scan with a step budget of our own. `Scanner.scan` allows four steps for each input byte,
which lets token-dense text run for seconds before any limit on tokens can be checked. The
prologue is `Scanner.scan`'s, and the loop is `Loop.run`, which `Loop.run_eq` proves equal to
`Scanner.scanLoop`. -/
def scan (input : String) : Except String (Array (Positioned YamlToken)) :=
  let s := (Scanner.ScannerState.mk' input).emit .streamStart
  let s := match s.peek? with
    | some '﻿' => s.consumeBOM
    | _ => s
  match Loop.run s (2 * maxTokens) with
  | .error (.fuelExhausted ..) => .error s!"input has more than {maxTokens} tokens"
  | .error err => .error (toString err)
  | .ok all =>
    let tokens := all.filter fun token => token.val != .placeholder
    if tokens.size > maxTokens then
      .error s!"input has {tokens.size} tokens; this package reads at most {maxTokens}"
    else .ok tokens

/-- Deepest nesting the scanner's tokens open. Each block or flow collection start adds one level. -/
def tokenDepth (tokens : Array (Positioned YamlToken)) : Nat :=
  (tokens.foldl (init := ((0 : Nat), (0 : Nat))) fun state token =>
    match token.val with
    | .blockSequenceStart | .blockMappingStart | .flowSequenceStart | .flowMappingStart =>
      (state.1 + 1, max state.2 (state.1 + 1))
    | .blockEnd | .flowSequenceEnd | .flowMappingEnd => (state.1 - 1, state.2)
    | _ => state).2

/-- Stand-in for an alias while the parser runs. L4YAML's parser copies an anchor's value into
its anchor table each time a later anchor contains an alias to it, so nine nested lines can ask
for hundreds of millions of values before any caller sees a result. A plain scalar that starts
with NUL cannot come from the input, because `load` refuses input that contains NUL. -/
def maskAlias (name : String) (pos : YamlPos) : YamlToken :=
  .scalar ("\x00" ++ name ++ "\x00" ++ toString pos.line ++ "\x00" ++ toString pos.col) .plain

/-- Replace each alias token with its stand-in. An alias cannot carry an anchor or a tag. -/
def maskAliases (tokens : Array (Positioned YamlToken)) : Except String (Array (Positioned YamlToken)) :=
  (tokens.foldl (init := ((Except.ok #[] : Except String (Array (Positioned YamlToken))), false))
    fun state token =>
      match state.1, token.val with
      | .error err, _ => (.error err, false)
      | .ok out, .alias name =>
        if state.2 then (.error s!"alias '*{name}' follows an anchor or a tag at line {token.pos.line}", false)
        else (.ok (out.push { token with val := maskAlias name token.pos }), false)
      | .ok out, .anchor _ => (.ok (out.push token), true)
      | .ok out, .tag .. => (.ok (out.push token), true)
      | .ok out, _ => (.ok (out.push token), false)).1

/-- What a value comes to once each alias in it is replaced by a copy of its anchor. -/
structure Size where
  /-- Scalars, sequences, and mappings, counting mapping keys. -/
  values : Nat
  /-- UTF-8 bytes of scalar text. -/
  bytes : Nat
  /-- Levels of sequences and mappings. The tokens undercount this when a sequence sits at its
  parent mapping's indentation. -/
  depth : Nat

/-- Sizes of two neighbours in one collection. -/
def Size.beside (a b : Size) : Size := ⟨a.values + b.values, a.bytes + b.bytes, max a.depth b.depth⟩

/-- Size of a collection that holds `inner`. -/
def Size.around (inner : Size) : Size := ⟨inner.values + 1, inner.bytes, inner.depth + 1⟩

/-- Put the aliases back and measure the value as it will be once each alias is replaced by a
copy. `bound` holds that size for every anchor bound so far, most recent first. An anchor binds
after its own content, the order `YamlValue.resolveAliasesOrdered` uses. An alias with no anchor
before it is the error the parser would have reported. -/
def restore (v : YamlValue) (bound : List (String × Size)) :
    Except String (YamlValue × Size × List (String × Size)) :=
  match v with
  | .alias name => .ok (.alias name, (bound.lookup name).getD ⟨1, 0, 0⟩, bound)
  | .scalar s =>
    if s.style == .plain && s.content.startsWith "\x00" then
      match s.content.splitOn "\x00" with
      | [_, name, line, col] =>
        match bound.lookup name with
        | some size => .ok (.alias name, size, bound)
        | none => .error (toString (ScanError.undefinedAlias name line.toNat! col.toNat!))
      | _ => .error "internal: malformed alias stand-in"
    else
      let size : Size := ⟨1, s.content.utf8ByteSize, 0⟩
      .ok (v, size, match s.anchor with | some name => (name, size) :: bound | none => bound)
  | .sequence style items tag anchor =>
    match goItems items.toList [] ⟨0, 0, 0⟩ bound with
    | .error err => .error err
    | .ok (values, inner, bound) =>
      .ok (.sequence style values.toArray tag anchor, inner.around,
        match anchor with | some name => (name, inner.around) :: bound | none => bound)
  | .mapping style pairs tag anchor =>
    match goPairs pairs.toList [] ⟨0, 0, 0⟩ bound with
    | .error err => .error err
    | .ok (values, inner, bound) =>
      .ok (.mapping style values.toArray tag anchor, inner.around,
        match anchor with | some name => (name, inner.around) :: bound | none => bound)
where
  -- These two walk a collection with the results so far in `done` and `size`, so the call for the
  -- next item is the last thing they do. A collection's length then costs no call stack.
  goItems : List YamlValue → List YamlValue → Size → List (String × Size) →
      Except String (List YamlValue × Size × List (String × Size))
    | [], done, size, bound => .ok (done.reverse, size, bound)
    | v :: rest, done, size, bound =>
      match restore v bound with
      | .error err => .error err
      | .ok (value, more, bound) => goItems rest (value :: done) (size.beside more) bound
  goPairs : List (YamlValue × YamlValue) → List (YamlValue × YamlValue) → Size → List (String × Size) →
      Except String (List (YamlValue × YamlValue) × Size × List (String × Size))
    | [], done, size, bound => .ok (done.reverse, size, bound)
    | (k, v) :: rest, done, size, bound =>
      match restore k bound with
      | .error err => .error err
      | .ok (key, keySize, bound) =>
        match restore v bound with
        | .error err => .error err
        | .ok (value, valueSize, bound) =>
          goPairs rest ((key, value) :: done) (size.beside (keySize.beside valueSize)) bound

/-- Restore every document and measure the stream. Anchors do not carry from one document to the next. -/
def restoreAll (docs : List YamlDocument) : Except String (List YamlValue × Size) :=
  go docs [] ⟨0, 0, 0⟩
where
  go : List YamlDocument → List YamlValue → Size → Except String (List YamlValue × Size)
    | [], done, size => .ok (done.reverse, size)
    | doc :: rest, done, size =>
      match restore doc.value [] with
      | .error err => .error err
      | .ok (value, more, _) => go rest (value :: done) (size.beside more)

/-- Read a stream of documents within the limits. Aliases are replaced by copies. Each limit is
checked before the work it bounds: bytes before scanning, tokens while scanning, nesting before
parsing, and the size of the result before any alias is copied. -/
def load (input : String) : Except String (Array YamlValue) :=
  if input.utf8ByteSize > maxBytes then
    .error s!"input is {input.utf8ByteSize} bytes; this package reads at most {maxBytes}"
  else if input.any (· == '\x00') then .error "input contains a NUL character"
  else match scan input with
  | .error err => .error err
  | .ok tokens =>
    if tokenDepth tokens > maxDepth then
      .error s!"collections are nested more than {maxDepth} levels deep"
    else match maskAliases tokens with
    | .error err => .error err
    | .ok masked =>
      match TokenParser.parseStream masked with
      | .error err => .error (toString err)
      | .ok docs =>
        match restoreAll docs.toList with
        | .error err => .error err
        | .ok (values, size) =>
          if size.values > maxNodes then
            .error s!"the stream holds {size.values} values once aliases are copied; this package builds at most {maxNodes}"
          else if size.bytes > maxBytes then
            .error s!"the stream holds {size.bytes} bytes of text once aliases are copied; this package builds at most {maxBytes}"
          else if size.depth > maxDepth then
            .error s!"collections are nested more than {maxDepth} levels deep"
          else .ok (values.map fun value => (value.resolveAliasesOrdered #[]).fst.stripAnchors).toArray

/-- Read text this package wrote, with `parseText`, which `parseText_eq` proves equal to L4YAML's
`parseYaml`. The text holds no alias and its size follows from a value that passed the limits, so
they are not applied again. -/
def reread (text : String) : Except String (Array YamlValue) :=
  match parseText text with
  | .error err => .error (toString err)
  | .ok docs => .ok (docs.map fun doc => doc.value)

/-- Compare two streams document by document with upstream's `Emit.contentEq`. -/
def sameContent : List YamlValue → List YamlValue → Bool
  | [], [] => true
  | a :: as, b :: bs => Emit.contentEq a b && sameContent as bs
  | _, _ => false

/-- Join the text of each document. A stream of one document has no marker. -/
def joined (texts : List String) : String :=
  match texts with
  | [text] => text
  | _ => texts.foldl (fun out text => out ++ "---\n" ++ text ++ "\n") ""

/-- Write a stream with `write`, read the text back, and return it only if every document
keeps its scalar text, item order, and structure. -/
def checked (write : YamlValue → String) (values : Array YamlValue) : Except String String :=
  let text := joined (values.toList.map write)
  match reread text with
  | .error err => .error ("written text does not parse: " ++ err)
  | .ok again =>
    if sameContent values.toList again.toList then .ok text
    else .error "written text reads back with different content"

/-- Parse a YAML stream and write it back in block style. Report an error if the written
text does not parse, or if any document's scalar text, item order, or structure changes when
it is read back. Tags, anchors, and formatting are not compared. -/
def normalize (input : String) : Except String String :=
  match load input with
  | .error err => .error err
  | .ok values => checked (fun value => Dump.dump value) values

/-- Parse a YAML stream and write each document with L4YAML's canonical emitter: one line,
flow collections, every scalar in double quotes. The same read-back check applies. -/
def canonical (input : String) : Except String String :=
  match load input with
  | .error err => .error err
  | .ok values => checked Emit.emit values

/-- Resolve a value to typed data. A scalar mapping key keeps its source text. -/
def typed : YamlValue → Schema.YamlType
  | .scalar s => Schema.scalarType s
  | .alias name => .str ("*" ++ name)
  | .sequence _ items _ _ => .seq (goItems items.toList []).toArray
  | .mapping _ pairs _ _ => .map (goPairs pairs.toList []).toArray
where
  -- As in `restore`: the results so far travel in `done`, so a long collection costs no call stack.
  goItems : List YamlValue → List Schema.YamlType → List Schema.YamlType
    | [], done => done.reverse
    | v :: rest, done => goItems rest (typed v :: done)
  goPairs : List (YamlValue × YamlValue) → List (Schema.YamlType × Schema.YamlType) →
      List (Schema.YamlType × Schema.YamlType)
    | [], done => done.reverse
    | (.scalar s, v) :: rest, done => goPairs rest ((.str s.content, typed v) :: done)
    | (k, v) :: rest, done => goPairs rest ((typed k, typed v) :: done)

/-- Parse a YAML stream into typed values, one per document: null, boolean, integer, float,
string, sequence, or mapping. -/
def parse (input : String) : Except String (Array Schema.YamlType) :=
  match load input with
  | .error err => .error err
  | .ok values => .ok (values.map typed)

end Yaml
