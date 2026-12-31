# frozen_string_literal: true

# Who may use a loaded package, and what one user can do to another.
# Run it as `ruby isolation.rb PACKAGE_ROOT OTHER_ROUTE_ROOT` with the gem
# installed. OTHER_ROUTE_ROOT is the installed package of the other route.
#
# Each case states what the package answers when it is reached, and what
# the client refuses in Ruby before it reaches the package.

require_relative "check"

Warning[:experimental] = false
Views = VoGraph::Views
package = Check.package
copies = VoGraph::Copies.new(package)
views = Views.new(package)
leaf = ->(n) { { kind: :leaf, n: n } }
tree = { kind: :children, xs: [leaf.(3), leaf.(2**70)] }
root = views.root(Views::TREE, tree)
works = -> { copies.call(:tree, tree) == tree && views.snapshot(root, :tree) == tree }
# What a block did: its value, the status of a refusal, or the class of an error.
seen = lambda do |&attempt|
  attempt.call
rescue VoGraph::Refused => e
  "status #{e.status}"
rescue Exception => e # rubocop:disable Lint/RescueException
  e.class.name
end
Check.recover = -> { Check.that(works.(), "the first user still works") }

# One runtime serves both libraries, whichever loaded first.
identities = package.runtime_identities
Check.that(identities[:copies] == identities[:views] && !identities[:copies].zero?, "both libraries report one Lean runtime")
again = VoGraph::Package.new(package.root, order: package.order.reverse)
Check.same(again.runtime_identities, identities, "a second Package object reaches the same libraries and runtime")
Check.same(VoGraph::Copies.new(again).call(:tree, tree), tree, "and its copies work beside the first")

# Another thread. The package gives the context to the thread that opened
# it, and it answers status 5 to any other thread. The client refuses a
# View call in Ruby, because closing queued tokens needs the owning thread.
observed = Thread.new do
  { copies: seen.() { copies.call(:tree, tree) }, open: seen.() { Views.new(package) }, view: seen.() { views.snapshot(root, :tree) } }
end.value
Check.same(observed, { copies: "status 5", open: "status 5", view: "VoGraph::IsolationError" }, "another thread is refused three ways")
2.times { Check.count_refusal(:native) }
Check.count_refusal(:ruby)
Check.recover.call

# A forked child has the parent's memory and none of the Lean runtime's
# threads. The package answers status 5 there, and the parent goes on.
reader, writer = IO.pipe
child = fork do
  reader.close
  answers = { copies: seen.() { copies.call(:tree, tree) }, open: seen.() { Views.new(package) }, view: seen.() { views.snapshot(root, :tree) } }
  writer.write(JSON.generate(answers))
  writer.close
  # Leave at once: the child must not run the parent's exit handlers or finalizers.
  exit!(0)
end
writer.close
answers = JSON.parse(reader.read, symbolize_names: true)
_, status = Process.wait2(child)
Check.same(answers, { copies: "status 5", open: "status 5", view: "VoGraph::IsolationError" }, "a forked child is refused three ways")
Check.that(status.exited? && status.exitstatus.zero?, "the child ended normally")
2.times { Check.count_refusal(:native) }
Check.count_refusal(:ruby)
Check.recover.call
Check.same(views.counts.values_at(:owners, :live), [1, 1], "the child changed nothing in the parent")

# A Ractor is refused by Ruby itself, before the package is asked.
ractor = Ractor.new(package.root) do |path|
  VoGraph::Copies.new(VoGraph::Package.new(path)).call(:tree, { kind: :leaf, n: 7 })
rescue Exception => e # rubocop:disable Lint/RescueException
  e.class.name
end
Check.same(ractor.take, "Ractor::IsolationError", "a second Ractor cannot load the client")
Check.count_refusal(:ruby)
Check.recover.call

# A Fiber runs on the thread that started it, so it is the same user.
Check.that(Fiber.new { works.() }.resume, "calls inside a Fiber work")
nested = Fiber.new { Fiber.new { views.visit(root) { copies.call(:tree, tree) } }.resume }.resume
Check.same(nested, tree, "a visit inside nested Fibers, with a copy inside its block")

# The copy operations have one switch for the whole process. An open the
# package refuses, from any caller, closes them for every caller. Views are
# a separate agreement and stay open.
open = package.function(:copies, "probe_open", 2)
wrong = Fiddle::Pointer.malloc(65, Fiddle::RUBY_FREE)
wrong[0, 65] = "#{'0' * 64}\0"
Check.same(open.call(package.constant("PROBE_ABI").to_i, wrong.to_i), 5, "an open with another identity is refused")
Check.count_refusal(:native)
Check.same(seen.() { copies.call(:tree, tree) }, "status 5", "and it closed the copies for the first user")
Check.count_refusal(:native)
Check.same(views.snapshot(root, :tree), tree, "the first user's View is unaffected")
Check.that(views.root(Views::TREE, tree).close.nil?, "and a new View root still opens")
copies.open
Check.that(works.(), "opening again restores the copies")
vo_open = package.function(:views, "vo_open", 3)
holder = Fiddle::Pointer.malloc(8, Fiddle::RUBY_FREE)
holder[0, 8] = "\0" * 8
Check.same([vo_open.call(package.constant("VO_ABI").to_i, wrong.to_i, holder.to_i), holder[0, 8].unpack1("Q")], [1, 0], "a View context for another component is refused and writes nothing")
Check.count_refusal(:native)
Check.recover.call

# The other route in the same process. Both routes name their libraries
# alike, so the second route's libraries bind to the first route's graph
# module, and the identity the second route asks for is not the one loaded.
other = VoGraph::Package.new(ARGV.fetch(1))
Check.that(other.constant("PROBE_ID") != package.constant("PROBE_ID"), "the other route has another identity")
Check.same(seen.() { VoGraph::Copies.new(other) }, "status 5", "the other route's copies are refused")
Check.count_refusal(:native)
second_route_views = seen.() { Views.new(other).destroy }
Check.that(second_route_views.is_a?(String), "the other route's Views are refused too: #{second_route_views}")
Check.count_refusal(:native)
copies.open
Check.that(works.(), "the first route works again after it opens again")

# Loading the package leaves Ruby's own safety net in place.
overflow = ->(depth) { overflow.(depth + 1) + 1 }
Check.same(seen.() { overflow.(0) }, "SystemStackError", "a Ruby stack overflow is still a SystemStackError")
hits = 0
previous = Signal.trap("USR1") { hits += 1 }
Process.kill("USR1", Process.pid)
20.times { hits.zero? ? sleep(0.01) : break }
Signal.trap("USR1", previous || "DEFAULT")
Check.same(hits, 1, "a Ruby signal handler still runs")
Check.recover.call

# A View is one claim on one token.
Check.same(seen.() { root.dup }, "TypeError", "a View cannot be duplicated")
Check.same(seen.() { root.clone }, "TypeError", "or cloned")
Check.same(seen.() { Marshal.dump(root) }, "TypeError", "or marshaled")
root.close
Check.same(views.destroy, Views::OK, "the context is destroyed")
Check.same(copies.live, 0, "nothing is live at the end")
Check.report("isolation", otherRouteViews: second_route_views, live: copies.live)
