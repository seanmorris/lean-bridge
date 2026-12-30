# frozen_string_literal: true

# What the package holds when a Ruby process or a visit block ends abruptly.
# Run it as `ruby faults.rb PACKAGE_ROOT SCENARIO`. Each scenario is one
# process, started by the harness, which records how the process ended and
# the line the exit handler printed.
#
# Ruby runs exit handlers after an uncaught exception, after exit and after
# a fatal signal it traps. The handler here asks the package how many owners
# it holds, checks that the context still serves a new root, and destroys
# it. Status 0 means the package let go of everything. Status 7 means a view
# was still pinned, because Ruby left a block by jumping over the package's
# frame.

require "json"
require "timeout"
require "vo_graph"

Views = VoGraph::Views
views = Views.new(VoGraph::Package.new(ARGV.fetch(0)))
tree = { kind: :children, xs: [{ kind: :leaf, n: 7 }, { kind: :leaf, n: 9 }] }
root = views.root(Views::TREE, tree)
child = views.child(root, 0)
note = {}
at_exit do
  before = views.counts
  usable = begin
    probe = views.root(Views::TREE, tree)
    same = views.snapshot(probe, :tree) == tree
    probe.close
    same
  rescue StandardError => e
    e.class.name
  end
  puts JSON.generate(note.merge(shutdown: true, ownersHeld: before[:owners], slotsHeld: before[:live], usable: usable, destroy: views.destroy))
  $stdout.flush
end
# What the caller of visit sees: the block's value, or the class of what was raised.
outcome = lambda do |&attempt|
  { value: attempt.call }
rescue Exception => e # rubocop:disable Lint/RescueException
  { raised: e.class.name }
end
readable = -> { views.snapshot(root, :tree) == tree && views.snapshot(child, :tree) == tree[:xs][0] }
deep = ->(depth) { deep.(depth + 1) + 1 }
from_method = ->(inner) { inner.call }

case ARGV.fetch(1)
when "return"
  # The script ends with an owner and a borrow still open.
when "exit" then exit(7)
when "uncaught" then raise "uncaught in the caller"
when "stack" then deep.(0)
when "abort" then abort("stopped by abort")
when "exit-bang" then exit!(11)
when "raise-in-block"
  note = outcome.() { views.visit(root) { raise ArgumentError, "raised inside a visit" } }.merge(readableAfter: readable.())
when "error-in-block"
  views.visit(root) { no_such_method }
when "exit-in-block"
  views.visit(root) { exit(9) }
when "throw-in-block"
  note = outcome.() { catch(:out) { views.visit(root) { throw :out, "thrown" } } }.merge(readableAfter: readable.())
when "break-in-block"
  note = outcome.() { views.visit(root) { break "broken out" } }.merge(readableAfter: readable.())
when "return-in-block"
  # A return inside the block would end the method around it. It cannot be repeated from the client.
  leaving = lambda do
    views.visit(root) { return "returned" } # rubocop:disable Lint/NonLocalExitFromIterator
    "after the visit"
  end
  note = outcome.() { from_method.(leaving) }.merge(readableAfter: readable.())
when "stack-in-block"
  note = outcome.() { views.visit(root) { deep.(0) } }.merge(readableAfter: readable.())
when "timeout-in-block"
  note = outcome.() { views.visit(root) { Timeout.timeout(0.05) { sleep 5 } } }.merge(readableAfter: readable.())
when "signal-in-block"
  # Ruby raises a SignalException in the main thread, which is inside the block.
  views.visit(root) do
    Process.kill("TERM", Process.pid)
    sleep 5
  end
when "exit-bang-in-block"
  views.visit(root) { exit!(12) }
when "unguarded-raise"
  # Without the client's Fiber and rescue, the exception jumps over the package's frame.
  note = outcome.() { views.visit_unguarded(root) { raise ArgumentError, "raised inside a visit" } }
when "unguarded-break"
  note = outcome.() { views.visit_unguarded(root) { break "broken out" } }
else
  warn "Unknown scenario"
  exit!(2)
end
