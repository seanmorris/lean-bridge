# frozen_string_literal: true

# An installed Ruby caller for the live Views of M6.
# Run it as `ruby views.rb PACKAGE_ROOT` with the gem installed.
#
# It follows the stated rules of the View interface: a closed token is zeroed
# and a kept copy is stale, children borrow from their anchor, a retained
# child owns itself, a visit pins its view, pass-back needs the exact site,
# an edit makes a new root, and a refusal changes nothing.

require_relative "check"

Views = VoGraph::Views
package = Check.package
views = Views.new(package)
big = 2**129 + 1
leaf = ->(n) { { kind: :leaf, n: n } }
branch = ->(*trees) { { kind: :children, xs: trees } }
nested_branch = ->(*pairs) { { kind: :branch, children: { pairs: pairs } } }
checked = { item: big, count: 5 }
deep = branch.(leaf.(big))
tree = branch.(leaf.(3), leaf.(5), deep)
other = leaf.(13)
flat = { pairs: [["b", leaf.(3)], ["a", tree], ["b", leaf.(5)]] }
dict = { pairs: [["", leaf.(5)], ["a", tree], ["b", leaf.(3)]] }
nested = nested_branch.(["a", nested_branch.(["k", leaf.(big)])], ["b", leaf.(7)])
nested_other = leaf.(11)
fixture = {
  Views::CHECKED => [:checked, checked], Views::TREE => [:tree, tree], Views::ENTRIES => [:entries, flat],
  Views::NESTED => [:nested, nested], Views::ENTRY_TREES => [:entries, dict], Views::HASH_TREES => [:entries, dict],
  Views::NESTED_TREES => [:nested, nested]
}
sites = fixture.keys
root_at = ->(site) { views.root(site, fixture.fetch(site)[1]) }
is = ->(view, shape, expected, label) { Check.same(views.snapshot(view, shape), expected, label) }
held = -> { views.counts.values_at(:owners, :live) }
# A copy of a view with one bit of its token changed.
forge = lambda do |view, word, bit|
  words = view.token.unpack("Q4")
  words[word] ^= 1 << bit
  view.copy.tap { |forged| forged.instance_variable_set(:@token, words.pack("Q4")) }
end
# After a refusal an ordinary sequence must still work and leave nothing behind.
Check.recover = lambda do
  before = held.()
  view = views.root(Views::CHECKED, checked)
  Check.same(views.snapshot(view, :checked), checked, "a valid sequence works after a refusal")
  view.close
  Check.same(held.(), before, "a valid sequence leaves nothing behind")
end
Check.same(held.(), [0, 0], "a new context holds nothing")

# Tokens: a closed token is zeroed and closes again. A copy kept from before is stale.
root = views.root(Views::TREE, tree)
Check.same(held.(), [1, 1], "a root is one owner in one slot")
is.(root, :tree, tree, "a snapshot is the value")
kept = root.copy
root.close
Check.that(!root.open?, "closing zeroes the token")
root.close
Check.same(held.(), [0, 0], "a closed root is gone")
Check.refused("closing a stale copy", Views::STALE) { kept.close }
Check.that(kept.open?, "a refused close leaves its token alone")
Check.refused("a snapshot through a stale copy", Views::STALE) { views.snapshot(kept, :tree) }
Check.refused("retaining a stale copy", Views::STALE) { views.retain(kept) }
Check.refused("a child of a stale copy", Views::STALE) { views.child(kept, 0) }
Check.refused("passing a stale copy", Views::STALE) { views.pass(Views::TREE, kept) }
again = views.root(Views::TREE, other)
Check.refused("a stale copy after the slot is reused", Views::STALE) { views.snapshot(kept, :tree) }
is.(again, :tree, other, "the new owner is unaffected")
again.close
kept.forget

# Children borrow from their anchor and expire with it. A retained child owns itself.
root = views.root(Views::TREE, tree)
first = views.child(root, 0)
third = views.child(root, 2)
inner = views.child(third, 0)
Check.same(held.(), [1, 4], "borrowed children take slots and own nothing")
is.(first, :tree, leaf.(3), "the first child")
is.(third, :tree, deep, "the third child")
is.(inner, :tree, leaf.(big), "a child of a child")
Check.refused("a child past the end") { views.child(root, 3) }
Check.refused("a child of a leaf") { views.child(first, 0) }
retained = views.retain(third)
Check.same(held.(), [2, 5], "a retained child is a second owner")
root.close
[first, third, inner].each do |borrowed|
  Check.refused("a borrow after its anchor closed", Views::STALE) { views.snapshot(borrowed, :tree) }
  borrowed.forget
end
Check.same(held.(), [1, 1], "closing the anchor freed its borrows")
is.(retained, :tree, deep, "the retained child still works")
under = views.child(retained, 0)
Check.same(held.()[1], 2, "a borrow from the retained owner")
under.close
Check.same(held.(), [1, 1], "a borrow can be closed on its own")
retained.close

# A visited view is pinned while its block runs.
root = views.root(Views::TREE, tree)
seen = { calls: 0, inner: 0, busy: [], snapshot: nil }
value = views.visit(root) do
  seen[:calls] += 1
  seen[:busy] << views.destroy
  views.visit(root) do
    seen[:inner] += 1
    seen[:busy] << views.destroy
  end
  seen[:snapshot] = views.snapshot(root, :tree)
  root.close
  :finished
end
Check.same(value, :finished, "visit returns the value of its block")
Check.same([seen[:calls], seen[:inner]], [1, 1], "each block ran once")
Check.same(seen[:busy], [Views::BUSY, Views::BUSY], "the context cannot be destroyed from inside a block")
2.times { Check.count_refusal(:native) }
Check.same(seen[:snapshot], tree, "the pinned view can be read inside its block")
Check.that(!root.open? && views.open?, "closing the visited view inside its block is allowed")
Check.same(held.(), [0, 0], "the visited view is gone after the block")
# Whatever the block raises comes out of visit once the package has unpinned the view.
root = views.root(Views::TREE, tree)
[ArgumentError.new("caller error"), TypeError.new("caller type error"), Interrupt.new("as if by Ctrl-C")].each do |error|
  raised = begin
    views.visit(root) { raise error }
  rescue Exception => e # rubocop:disable Lint/RescueException
    e
  end
  Check.that(raised.equal?(error), "the block's own exception comes out of visit")
  is.(root, :tree, tree, "the view is readable after a raising block")
end
# break ends the visit early with a value. next gives the block's value.
Check.same(views.visit(root) { break :early }, :early, "break gives visit its value")
Check.same(views.visit(root) { next :skipped }, :skipped, "next gives the block's value")
is.(root, :tree, tree, "the view is readable after break and next")
root.close
Check.same(held.(), [0, 0], "no block left anything pinned or open")
ran = 0
gone = views.root(Views::TREE, other)
copy = gone.copy
gone.close
Check.refused("visiting a stale copy", Views::STALE) { views.visit(copy) { ran += 1 } }
Check.same(ran, 0, "a refused visit never calls its block")
copy.forget

# Passing back needs the exact site and makes a new owner without a snapshot.
sites.each do |site|
  shape, expected = fixture.fetch(site)
  root = root_at.(site)
  [0, *sites, 8].each do |wrong|
    next if wrong == site

    Check.refused("passing site #{site} as #{wrong}") { views.pass(wrong, root) }
  end
  before = views.counts
  passed = views.pass(site, root)
  after = views.counts
  Check.same(after.values_at(:owners, :passes, :snapshots), [before[:owners] + 1, before[:passes] + 1, before[:snapshots]], "passing site #{site} makes an owner and no snapshot")
  root.close
  is.(passed, shape, expected, "the passed owner of site #{site} outlives its source")
  passed.close
end
pairs = root_at.(Views::ENTRIES)
child = views.child(pairs, 1)
Check.refused("passing a child of plain pairs as pairs") { views.pass(Views::ENTRIES, child) }
passed = views.pass(Views::TREE, child)
pairs.close
child.forget
is.(passed, :tree, tree, "a child of plain pairs is a tree")
passed.close
# A root function is told its site, and serves only its own.
sites.each do |site|
  unless [Views::ENTRIES, Views::ENTRY_TREES, Views::HASH_TREES].include?(site)
    Check.refused("vo_entries at site #{site}") { views.root_at("vo_entries", site, dict) }
  end
  unless [Views::NESTED, Views::NESTED_TREES].include?(site)
    Check.refused("vo_nested at site #{site}") { views.root_at("vo_nested", site, nested) }
  end
end
Check.same(held.(), [0, 0], "nothing is left after passing")

# Edits make a new root. The view edited and the view a part came from stay as they were.
root = root_at.(Views::CHECKED)
edited = views.replace_fields(root, { item: 7, count: 11 })
is.(edited, :checked, { item: 7, count: 11 }, "replaced fields")
is.(root, :checked, checked, "the original checked record")
Check.refused("a zero count at the root", Views::REJECTED) { views.root(Views::CHECKED, { item: 7, count: 0 }) }
Check.refused("a zero count in an edit", Views::REJECTED) { views.replace_fields(root, { item: 7, count: 0 }) }
Check.refused("a child of a checked record") { views.child(root, 0) }
Check.refused("a tree snapshot of a checked record") { views.snapshot(root, :tree) }
root.close
edited.close

root = root_at.(Views::TREE)
part = views.root(Views::TREE, other)
edited = views.replace_element(root, 1, part)
swapped = views.replace_variant(root, part)
is.(edited, :tree, branch.(leaf.(3), other, deep), "a replaced element")
is.(swapped, :tree, other, "a replaced variant")
is.(root, :tree, tree, "the original tree")
is.(part, :tree, other, "the part that was passed in")
Check.refused("replacing an element past the end") { views.replace_element(root, 3, part) }
Check.refused("replacing an element of a leaf") { views.replace_element(part, 0, root) }
Check.refused("looking up a key in a tree") { views.lookup(root, "a") }
Check.refused("an entries snapshot of a tree") { views.snapshot(root, :entries) }
root.close
part.close
is.(edited, :tree, branch.(leaf.(3), other, deep), "the edited root outlives both sources")
edited.close
swapped.close

root = root_at.(Views::ENTRIES)
part = views.root(Views::TREE, other)
edited = views.replace_element(root, 2, part)
is.(edited, :entries, { pairs: [["b", leaf.(3)], ["a", tree], ["b", other]] }, "a replaced pair keeps its key, the order and the repeated key")
is.(root, :entries, flat, "the original pairs")
Check.refused("lookup on plain pairs") { views.lookup(root, "a") }
Check.refused("insert on plain pairs") { views.insert(root, "c", part) }
Check.refused("remove on plain pairs") { views.remove(root, "a") }
root.close
edited.close

root = root_at.(Views::NESTED)
nested_part = views.root(Views::NESTED, nested_other)
edited = views.replace_element(root, 0, nested_part)
is.(edited, :nested, nested_branch.(["a", nested_other], ["b", leaf.(7)]), "a replaced nested pair")
is.(root, :nested, nested, "the original nested value")
Check.refused("a tree as a nested part") { views.replace_element(root, 0, part) }
root.close
edited.close
nested_part.close

# Dictionaries: unique keys in canonical order, lookup, insert of an absent key, removal of a present one.
[Views::ENTRY_TREES, Views::HASH_TREES].each do |site|
  root = views.root(site, { pairs: dict[:pairs].reverse })
  is.(root, :entries, dict, "site #{site} is in canonical order")
  Check.refused("site #{site} with a repeated key", Views::REJECTED) { views.root(site, { pairs: [["a", other], ["a", other]] }) }
  found = views.lookup(root, "a")
  is.(found, :tree, tree, "a looked-up value")
  Check.refused("looking up an absent key", Views::MISSING) { views.lookup(root, "absent") }
  grown = views.insert(root, "c", part)
  is.(grown, :entries, { pairs: [*dict[:pairs], ["c", other]] }, "an inserted key")
  Check.refused("inserting a present key") { views.insert(root, "a", part) }
  less = views.remove(root, "a")
  is.(less, :entries, { pairs: [dict[:pairs][0], dict[:pairs][2]] }, "a removed key")
  Check.refused("removing an absent key", Views::MISSING) { views.remove(root, "absent") }
  is.(root, :entries, dict, "the original dictionary")
  # Numeric text is text. A key is never converted.
  numeric = views.root(site, { pairs: [["10", leaf.(1)], ["010", leaf.(2)], ["2", leaf.(3)]] })
  is.(numeric, :entries, { pairs: [["010", leaf.(2)], ["10", leaf.(1)], ["2", leaf.(3)]] }, "numeric keys are ordered as text")
  ten = views.lookup(numeric, "10")
  is.(ten, :tree, leaf.(1), "the key \"10\"")
  Check.refused("the key \" 10\"", Views::MISSING) { views.lookup(numeric, " 10") }
  [10, 10.0, true, nil, ["10"], :"10"].each do |bad|
    Check.refused("a key of class #{bad.class}", :ruby) { views.lookup(numeric, bad) }
    Check.refused("inserting under a key of class #{bad.class}", :ruby) { views.insert(numeric, bad, part) }
  end
  Check.refused("a key in another encoding", :ruby) { views.lookup(numeric, "10".encode(Encoding::UTF_16LE)) }
  Check.refused("a key that is not UTF-8", Views::INVALID) { views.lookup(numeric, "\xff") }
  Check.refused("an index given as text", :ruby) { views.child(numeric, "0") }
  Check.refused("an index given as a Float", :ruby) { views.child(numeric, 0.0) }
  Check.refused("a negative index", :ruby) { views.child(numeric, -1) }
  Check.refused("an index past 32 bits", :ruby) { views.child(numeric, 2**32) }
  ten.forget
  numeric.close
  root.close
  Check.refused("a looked-up value after its dictionary closed", Views::STALE) { views.snapshot(found, :tree) }
  found.forget
  grown.close
  less.close
end
root = views.root(Views::NESTED_TREES, nested_branch.(["b", leaf.(7)], ["a", nested_branch.(["k", leaf.(big)])]))
is.(root, :nested, nested, "the nested dictionary is in canonical order")
found = views.lookup(root, "a")
deeper = views.lookup(found, "k")
is.(deeper, :nested, leaf.(big), "a lookup inside a looked-up branch")
Check.refused("an absent nested key", Views::MISSING) { views.lookup(found, "a") }
Check.refused("a repeated nested key", Views::REJECTED) { views.root(Views::NESTED_TREES, nested_branch.(["a", leaf.(1)], ["a", leaf.(2)])) }
nested_part = views.root(Views::NESTED_TREES, nested_other)
grown = views.insert(root, "c", nested_part)
is.(grown, :nested, nested_branch.(["a", nested_branch.(["k", leaf.(big)])], ["b", leaf.(7)], ["c", nested_other]), "an inserted nested key")
Check.refused("a key of a nested leaf") { views.lookup(nested_part, "a") }
[found, deeper].each(&:forget)
[root, grown, nested_part, part].each(&:close)
Check.same(held.(), [0, 0], "nothing is left after the edits")

# A failed allocation changes nothing, and the next call works.
root = root_at.(Views::TREE)
part = views.root(Views::TREE, other)
dictionary = root_at.(Views::ENTRY_TREES)
before = views.counts
failing = {
  "a root" => -> { views.root(Views::TREE, tree) },
  "a retain" => -> { views.retain(root) },
  "a pass" => -> { views.pass(Views::TREE, root) },
  "an element edit" => -> { views.replace_element(root, 0, part) },
  "a variant edit" => -> { views.replace_variant(root, part) },
  "an insert" => -> { views.insert(dictionary, "c", part) },
  "a removal" => -> { views.remove(dictionary, "a") },
  "a snapshot" => -> { views.snapshot(root, :tree) }
}
failing.each do |label, attempt|
  Check.refused("#{label} with a failed allocation", Views::ALLOC) do
    views.fail_after(0)
    attempt.()
  ensure
    views.fail_after(nil)
  end
end
Check.same(views.counts.values_at(:owners, :live, :passes), before.values_at(:owners, :live, :passes), "failed allocations changed no count")
is.(root, :tree, tree, "the tree is as it was")
is.(dictionary, :entries, dict, "the dictionary is as it was")
too_deep = 200.times.reduce(leaf.(1)) { |value, _| branch.(value) }
Check.refused("a tree 200 steps deep", Views::LIMIT) { views.root(Views::TREE, too_deep) }

# A token is checked field by field. A changed token reaches nothing and harms nothing.
# This also proves the four stack words arrive as the token: one wrong bit in
# any of them is refused, and the true token is accepted.
4.times do |word|
  [0, 21, 42, 63].each do |bit|
    forged = forge.(root, word, bit)
    Check.refused("a snapshot with bit #{bit} of word #{word} changed") { views.snapshot(forged, :tree) }
    Check.refused("a retain with bit #{bit} of word #{word} changed") { views.retain(forged) }
    Check.refused("a child with bit #{bit} of word #{word} changed") { views.child(forged, 0) }
    Check.refused("an edit with bit #{bit} of word #{word} changed") { views.replace_variant(root, forged) }
    Check.refused("a close with bit #{bit} of word #{word} changed") { forged.close }
    forged.forget
    is.(root, :tree, tree, "the real owner is unharmed")
  end
end
zero = root.copy
zero.forget
zero.close
Check.refused("a snapshot through the zero token") { views.snapshot(zero, :tree) }
Check.refused("a retain of the zero token") { views.retain(zero) }
Check.refused("something that is not a View", :ruby) { views.snapshot(root.token, :tree) }
Check.refused("an unknown shape", :ruby) { views.snapshot(root, :forest) }

# A ticket carries an owner from one holder to the next, once.
twin = views.retain(root)
borrow = views.child(root, 0)
Check.refused("transferring a borrow") { views.transfer(borrow) }
source = root.copy
before = held.()
ticket = views.transfer(root)
Check.that(!root.open? && ticket.open?, "a transfer zeroes its source")
Check.same(held.(), [before[0], before[1] - 1], "the ticket still owns the value and the borrow is gone")
Check.refused("the source after a transfer", Views::STALE) { views.snapshot(source, :tree) }
Check.refused("a borrow of the source after a transfer", Views::STALE) { views.snapshot(borrow, :tree) }
Check.refused("a ticket used as a view") { views.snapshot(ticket, :tree) }
spent = ticket.copy
taken = views.take(ticket)
Check.that(!ticket.open? && taken.open?, "a take zeroes its ticket")
is.(taken, :tree, tree, "the taken owner")
Check.refused("taking a spent ticket", Views::STALE) { views.take(spent) }
owner_copy = taken.copy
Check.refused("taking an owner token") { views.take(owner_copy) }
owner_copy.forget
is.(taken, :tree, tree, "the owner is unharmed by that")
unclaimed = views.transfer(taken)
unclaimed.close
is.(twin, :tree, tree, "a retained twin is unaffected by transfers")
[source, borrow, spent].each(&:forget)

# vo_info reports on a live view and changes nothing.
info = views.info(twin)
second_twin = views.retain(twin)
Check.same(views.info(second_twin), info, "equal views report alike")
second_twin.close
Check.same(info[:size], 3, "a tree of three children has size 3")
flat_root = root_at.(Views::ENTRIES)
nested_root = root_at.(Views::NESTED)
Check.same([views.info(flat_root)[:size], views.info(nested_root)[:size]], [3, 2], "pairs report their number of pairs")
flat_root.close
nested_root.close

# A view belongs to the context that made it. A second context is separate.
second = Views.new(package)
theirs = second.root(Views::TREE, other)
Check.refused("a view of another context") { views.snapshot(theirs, :tree) }
Check.refused("retaining a view of another context") { views.retain(theirs) }
Check.refused("the second context reading a view of the first") { second.snapshot(twin, :tree) }
foreign_ticket = views.transfer(twin)
Check.refused("the second context taking a ticket of the first") { second.take(foreign_ticket) }
twin = views.take(foreign_ticket)
Check.same(second.snapshot(theirs, :tree), other, "the second context serves its own view")
# What destroying a context that still holds an owner says is recorded, not required.
destroy_with_owner = second.destroy
unless destroy_with_owner.zero?
  theirs.close
  Check.same(second.destroy, Views::OK, "the second context is destroyed once it is empty")
end
theirs.forget
Check.that(!second.open?, "the second context is gone")
Check.refused("a call on the destroyed context", Views::STALE) { second.counts }
is.(twin, :tree, tree, "the first context is unaffected")
[twin, part, dictionary].each(&:close)

final = views.counts
Check.same(final.values_at(:owners, :live), [0, 0], "every owner is closed")
Check.same(views.destroy, Views::OK, "the context is destroyed")
Check.report("views", sites: sites.size, destroyWithLiveOwner: destroy_with_owner, owners: final[:owners], live: final[:live])
