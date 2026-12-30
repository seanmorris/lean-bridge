# frozen_string_literal: true

# What Ruby's garbage collector does with Views.
# Run it as `ruby gc.rb PACKAGE_ROOT` with the gem installed.
#
# A View that is collected before it was closed must still be closed. A
# finalizer may run on any thread and at any allocation, so it calls nothing
# in the package. It queues its token, and the owning thread closes the
# queued tokens at its next call.

require_relative "check"

Views = VoGraph::Views
package = Check.package
copies = VoGraph::Copies.new(package)
views = Views.new(package)
leaf = ->(n) { { kind: :leaf, n: n } }
tree = { kind: :children, xs: [leaf.(3), leaf.(2**70), { kind: :children, xs: [leaf.(5)] }] }
owners = -> { views.counts[:owners] }
# Run a block where no stack slot of this thread can keep its objects alive:
# a Fiber has its own stack, and that stack is gone when the Fiber ends.
apart = ->(&block) { Fiber.new(&block).resume }
collect = -> { 4.times { GC.start } }
# Ruby scans the machine stack conservatively, so a stale slot can keep one
# object alive past a collection. Overwrite the stack and collect again until
# the count of owners settles where it must, or give up after 20 rounds.
scrub = ->(depth) { depth.zero? ? 0 : scrub.(depth - 1) + 1 }
settles = lambda do |expected|
  20.times.any? do
    scrub.(300)
    apart.() { Array.new(300) { Object.new } }
    collect.()
    owners.() == expected
  end
end

# Dropped owners are closed after collection, at the next call.
apart.() { 500.times { views.root(Views::TREE, tree) } }
collect.()
Check.that(views.session.pending.size.positive?, "collection queued tokens and closed none by itself")
Check.that(settles.(0), "500 dropped roots are closed at a later call")
Check.same(views.counts.values_at(:owners, :live), [0, 0], "and their slots are free")

# Closing by hand leaves nothing for the collector to close twice.
apart.() do
  200.times do
    root = views.root(Views::TREE, tree)
    child = views.child(root, 0)
    child.close
    root.close
  end
end
collect.()
Check.same(views.session.pending.size, 0, "a closed View queues nothing when it is collected")
Check.same(owners.(), 0, "closing by hand and collecting leaves no owner")

# A borrowed child keeps the Ruby object of its anchor alive.
apart.() do
  child = views.child(views.root(Views::TREE, tree), 1)
  grandchild = views.child(views.child(views.root(Views::TREE, tree), 2), 0)
  collect.()
  Check.same(owners.(), 2, "two roots stay open while their borrows are in use")
  Check.same(views.snapshot(child, :tree), leaf.(2**70), "a borrow is readable when only it is referenced")
  Check.same(views.snapshot(grandchild, :tree), leaf.(5), "and so is a borrow of a borrow")
end
Check.that(settles.(0), "dropping the borrows lets their roots be collected and closed")
# A retained child owns itself, so its source can go.
kept = apart.() { views.retain(views.child(views.root(Views::TREE, tree), 1)) }
Check.that(settles.(1), "the source of a retained child is collected")
Check.same(views.snapshot(kept, :tree), leaf.(2**70), "the retained child is still readable")
kept.close

# A finalizer that runs on another thread only queues.
apart.() { 100.times { views.root(Views::TREE, tree) } }
Thread.new { collect.() }.join
Check.that(settles.(0), "owners collected from another thread are closed by the owning thread")

# Compaction moves Ruby objects. Open tokens and calls in progress are unaffected.
compacts = GC.respond_to?(:compact)
root = views.root(Views::TREE, tree)
borrowed = views.child(root, 2)
if compacts
  3.times { GC.compact }
  GC.auto_compact = true if GC.respond_to?(:auto_compact=)
end
Check.same(views.snapshot(root, :tree), tree, "a View is readable after compaction")
Check.same(views.snapshot(borrowed, :tree), tree[:xs][2], "and so is its borrow")
wide = { kind: :children, xs: Array.new(2000) { |index| leaf.(2**64 + index) } }
Check.same(copies.call(:tree, wide), wide, "a wide copy is exact with automatic compaction on")
seen = views.visit(root) do
  GC.compact if compacts
  GC.start
  views.snapshot(root, :tree)
end
Check.same(seen, tree, "collecting and compacting inside a visit block")
GC.auto_compact = false if GC.respond_to?(:auto_compact=)
borrowed.close
root.close

# With a collection at every allocation, a value the client forgot to hold
# during a call would be freed under it.
GC.stress = true
begin
  stressed = copies.call(:tree, tree)
  stressed_pairs = copies.call(:entry_trees, { pairs: [["b", leaf.(1)], ["a", tree]] })
  root = views.root(Views::TREE, tree)
  inner = views.child(root, 2)
  stressed_snapshot = views.snapshot(inner, :tree)
  stressed_visit = views.visit(root) { views.snapshot(root, :tree) }
  refused = begin
    views.child(root, 9)
  rescue VoGraph::Refused => e
    e.status
  end
  inner.close
  root.close
ensure
  GC.stress = false
end
Check.same(stressed, tree, "a copy under GC stress")
Check.same(stressed_pairs, { pairs: [["a", tree], ["b", leaf.(1)]] }, "a dictionary under GC stress")
Check.same(stressed_snapshot, tree[:xs][2], "a View snapshot under GC stress")
Check.same(stressed_visit, tree, "a visit under GC stress")
Check.same(refused, Views::MISSING, "a refusal under GC stress")
Check.count_refusal(:native)

# Many calls leave nothing behind on either side.
2000.times { |index| copies.call(:checked, { item: 2**80 + index, count: 1 }) }
Check.same(copies.live, 0, "2,000 copies leave nothing live")
Check.that(settles.(0), "nothing is open at the end")
Check.same(views.counts[:live], 0, "and no slot is taken")
Check.same(views.destroy, Views::OK, "the context is destroyed")
Check.report("gc", compaction: compacts, live: copies.live)
