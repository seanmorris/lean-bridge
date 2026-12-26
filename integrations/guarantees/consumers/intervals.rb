# Exercise the installed API without loading package build tools.
require "lean_bridge/intervals"

api = LeanBridge::Intervals
checked = api::Checked
value = api::Interval
good = value.new(lo: 3, hi: 10)
bad = value.new(lo: 10, hi: 3)
input = checked::WidthInput
table = checked::WidthsInput

def refused(error)
  yield
  raise "expected #{error}"
rescue error => exc
  exc
end

raise unless api.width(good) == 7
raise unless input.create(value.new(lo: 3, hi: 3)).call.zero?
raise unless input.create(value.new(lo: 0, hi: 2**2048)).call == 2**2048
refused(RangeError) { api.width(bad) }
issue = refused(checked::ValidationError) { input.create(bad) }.issue
raise unless issue.kind == :rejected && issue.code == "interval.reversed"
raise unless issue.argument.zero? && issue.path == ["hi"]
raise unless issue.frozen? && issue.path.frozen? && issue.path.first.frozen? && issue.code.frozen?
[true, -1, 1.5, "3", nil].each do |lo|
  invalid = input.try_create(value.new(lo: lo, hi: 10))
  raise unless invalid.kind == :conversion && invalid.code.nil?
end
raise unless table.try_create([[]] * 1_048_577).kind == :budget
row = [good]
rows = [row, row]
saved = table.create(rows)
row[0] = value.new(lo: 3, hi: 20)
rows.clear
GC.start
answer = saved.call
raise unless answer == [[7], [7]]
answer[0][0] = 500
raise unless saved.call == [[7], [7]]
refused(TypeError) { saved.dup }
refused(TypeError) { Class.instance_method(:allocate).bind_call(table).call }
raise unless input.create(good).call == 7
puts "ok"
