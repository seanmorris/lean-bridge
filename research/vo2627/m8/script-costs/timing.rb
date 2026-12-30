# Measure the installed gem in a fresh Ruby process: the workload of
# ../python/timing.py, case for case.
#
#   ruby timing.rb PACKAGE_ROOT ROUTE OFFSET
#
# The tree has 128 leaves numbered 1 to 128. Three cases read leaf 64, three
# read all 128 leaves. Every case checks its answer, 64 or 8,256, and that
# the package holds one owner and nothing else afterwards. OFFSET rotates
# the order of the cases. VO_ORDER names the library loaded first.
clock = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC, :nanosecond) }
start = clock.()
require "json"
require "vo_graph"
order = ENV.fetch("VO_ORDER", "copies,views").split(",").map(&:to_sym)
package = VoGraph::Package.new(ARGV.fetch(0), order: order)
copies = VoGraph::Copies.new(package)
loaded = clock.() - start
Views = VoGraph::Views
tree = { kind: :children, xs: (1..128).map { |n| { kind: :leaf, n: n } } }
start = clock.()
views = Views.new(package)
opened = clock.() - start
start = clock.()
first = copies.call(:tree, tree)
copied = clock.() - start
raise "first copy" unless first == tree
start = clock.()
root = views.root(Views::TREE, tree)
created = clock.() - start

# A borrowed child of a view, closed when the block ends.
leaf = lambda do |parent, index|
  child = views.child(parent, index)
  begin
    views.snapshot(child, :tree)[:n]
  ensure
    child.close
  end
end
cases = {
  one_copy: -> { copies.call(:tree, tree)[:xs][63][:n] },
  one_fresh: lambda do
    parent = views.root(Views::TREE, tree)
    begin
      leaf.(parent, 63)
    ensure
      parent.close
    end
  end,
  one_existing: -> { leaf.(root, 63) },
  scan_copy: -> { copies.call(:tree, tree)[:xs].sum { |item| item[:n] } },
  scan_snapshot: -> { views.snapshot(root, :tree)[:xs].sum { |item| item[:n] } },
  scan_children: -> { (0...128).sum { |index| leaf.(root, index) } },
}
names = cases.keys
rounds = []
12.times do |k|
  row = []
  6.times do |i|
    j = (i + k + Integer(ARGV.fetch(2))) % 6
    start = clock.()
    total = cases[names[j]].()
    elapsed = clock.() - start
    raise "#{names[j]} gave #{total}" unless total == (j < 3 ? 64 : 8256)
    counts = views.counts
    raise "left something open" unless counts[:owners] == 1 && counts[:live] == 1 && copies.live.zero?
    row << [names[j], elapsed, total]
  end
  rounds << row if k >= 3
end
root.close
GC.start
counts = views.counts
raise "an owner is left" unless counts[:owners].zero? && counts[:live].zero?
start = clock.()
status = views.destroy
closed = clock.() - start
raise "destroy gave #{status}" unless status.zero?
puts JSON.generate(
  route: ARGV.fetch(1), first: order.first, ruby: RUBY_VERSION, load: loaded, open: opened,
  firstCopy: copied, root: created, close: closed, rounds: rounds,
  final: { owners: counts[:owners], slots: counts[:live], passes: counts[:passes], snapshots: counts[:snapshots] }
)
