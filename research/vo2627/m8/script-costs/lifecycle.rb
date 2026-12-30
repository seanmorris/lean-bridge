# Memory, failure recovery and cleanup of the installed gem in one fresh
# Ruby process.
#
#   ruby lifecycle.rb PACKAGE_ROOT ROUTE
#
# It reads the process's own memory from /proc/self/status at each stage,
# runs the six cases of timing.rb 100 times and then in thousands, reading
# the memory after each thousand, to see whether it grows (VO_THOUSANDS says
# how many thousands, 1 unless set),
# provokes six kinds of failure and checks after each that the next read
# works, times the six cases before and after the failures, copies and roots
# the widest tree the package accepts twice, and ends by closing everything.
clock = -> { Process.clock_gettime(Process::CLOCK_MONOTONIC, :nanosecond) }
memory = lambda do
  fields = File.read("/proc/self/status").scan(/^(VmRSS|VmHWM|RssAnon|RssFile):\s+(\d+) kB$/).to_h
  { rssKb: fields["VmRSS"].to_i, peakKb: fields["VmHWM"].to_i, anonKb: fields["RssAnon"].to_i, fileKb: fields["RssFile"].to_i }
end
stages = []
copies = views = nil
stage = lambda do |name|
  GC.start
  held = views&.open? ? views.counts : {}
  stages << { stage: name, **memory.(), owners: held[:owners], slots: held[:live], live: copies&.live }
end
require "json"
stage.("start")
require "vo_graph"
order = ENV.fetch("VO_ORDER", "copies,views").split(",").map(&:to_sym)
package = VoGraph::Package.new(ARGV.fetch(0), order: order)
copies = VoGraph::Copies.new(package)
stage.("loaded")
Views = VoGraph::Views
Refused = VoGraph::Refused
views = Views.new(package)
stage.("opened")
tree = { kind: :children, xs: (1..128).map { |n| { kind: :leaf, n: n } } }
raise "first copy" unless copies.call(:tree, tree) == tree
root = views.root(Views::TREE, tree)
stage.("first")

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
steady = lambda do
  counts = views.counts
  raise "left something open" unless counts[:owners] == 1 && counts[:live] == 1 && copies.live.zero?
end
# Run every case once and return its time. Each answer is checked.
round = lambda do
  cases.each_with_index.to_h do |(name, work), j|
    start = clock.()
    total = work.()
    elapsed = clock.() - start
    raise "#{name} gave #{total}" unless total == (j < 3 ? 64 : 8256)
    steady.()
    [name, elapsed]
  end
end
median = ->(values) { values.sort[values.size / 2] }
medians = ->(rows) { cases.keys.to_h { |name| [name, median.(rows.map { |row| row[name] })] } }

100.times { round.() }
stage.("worked")
GC.start
readings = [memory.()[:anonKb]]
Integer(ENV.fetch("VO_THOUSANDS", "1")).times do
  1000.times { round.() }
  GC.start
  readings << memory.()[:anonKb]
end
growth = { rounds: 1000, anonKb: readings }
before = medians.(Array.new(9) { round.() })

# Failures. After each one a read of leaf 64 must work, and the package
# must hold exactly what it held before.
recovery = []
failure = lambda do |name, &attempt|
  start = clock.()
  outcome = attempt.()
  elapsed = clock.() - start
  start = clock.()
  answer = cases[:one_existing].()
  recovered = clock.() - start
  raise "#{name}: the next read gave #{answer}" unless answer == 64
  steady.()
  recovery << { case: name, **outcome, failureNs: elapsed, nextReadNs: recovered }
end
status = lambda do |&attempt|
  attempt.()
  raise "accepted"
rescue Refused => refusal
  refusal.status
end
failure.("a value the package refuses") { { status: status.() { copies.call(:checked, { item: 1, count: 0 }) } } }
deep = (1..64).reduce({ kind: :leaf, n: 7 }) { |inner, _| { kind: :children, xs: [inner] } }
failure.("a tree one step too deep") { { status: status.() { copies.call(:tree, deep) } } }
failure.("allocations that fail during a copy") do
  failed = 0
  loop do
    copies.fail_after(failed)
    begin
      result = copies.call(:tree, tree)
      copies.fail_after(nil)
      raise "wrong copy" unless result == tree
      break
    rescue Refused => refusal
      copies.fail_after(nil)
      raise "status #{refusal.status}" unless refusal.status == 3 && copies.live.zero?
      failed += 1
    end
  end
  { status: 3, failures: failed }
end
failure.("an allocation that fails for a new root") do
  views.fail_after(0)
  begin
    { status: status.() { views.root(Views::TREE, tree) } }
  ensure
    views.fail_after(nil)
  end
end
failure.("a borrow used after its owner closed") do
  parent = views.root(Views::TREE, tree)
  child = views.child(parent, 0)
  parent.close
  { status: status.() { views.snapshot(child, :tree) } }
end
failure.("an error raised inside a visit block") do
  message = begin
    views.visit(root) { raise ArgumentError, "raised inside" }
  rescue ArgumentError => error
    error.message
  end
  { raised: message }
end
after = medians.(Array.new(9) { round.() })

# The widest tree the package accepts has 65,535 leaves. That tree twice,
# to see whether the memory the first pass leaves with Ruby is used again
# by the second.
large = []
2.times do |pass|
  wide = { kind: :children, xs: (1..65_535).map { |n| { kind: :leaf, n: n } } }
  start = clock.()
  sum = copies.call(:tree, wide)[:xs].sum { |item| item[:n] }
  copy_time = clock.() - start
  start = clock.()
  big = views.root(Views::TREE, wide)
  root_time = clock.() - start
  start = clock.()
  seen = views.snapshot(big, :tree)[:xs].sum { |item| item[:n] }
  snapshot_time = clock.() - start
  stage.("wide#{pass + 1}")
  big.close
  wide = nil
  large << { leaves: 65_535, copySum: sum, snapshotSum: seen, copyNs: copy_time, rootNs: root_time, snapshotNs: snapshot_time }
  stage.("wide#{pass + 1}Closed")
  steady.()
end


# The gem adds no limit of its own: one more leaf is refused by the package.
too_wide = { kind: :children, xs: (1..65_536).map { |n| { kind: :leaf, n: n } } }
widest = { leaves: 65_535, refusedAt: 65_536, refusal: "status #{status.() { copies.call(:tree, too_wide) }}" }
too_wide = nil
steady.()

root.close
tree = nil
stage.("closed")
destroyed = views.destroy
final = { live: copies.live, destroy: destroyed }
stages << { stage: "destroyed", **memory.(), owners: nil, slots: nil, live: copies.live }
puts JSON.generate(
  route: ARGV.fetch(1), first: order.first, ruby: RUBY_VERSION, stages: stages, growth: growth, widest: widest, large: large,
  recovery: recovery, before: before, after: after, final: final
)
