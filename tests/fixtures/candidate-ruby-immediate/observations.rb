# frozen_string_literal: true
require "json"
require "lean_bridge/dials"

d = LeanBridge::Dials
error = lambda do |klass, &action|
  begin
    action.call
  rescue klass => e
    [e.declaration, e.is_a?(d::DeclaredError) ? e.payload : e.message]
  else
    raise "expected a cursor failure"
  end
end

snapshots = [d.counts]
empty = d.sequence(0)
snapshots << d.counts
raise "empty sequence yielded an item" unless empty.to_a.empty?
snapshots << d.counts
empty.close
snapshots << d.counts
factory = error.call(d::DeclaredError) { d.checked(0) }
checked = d.checked(1)
first = checked.next
step = error.call(d::DeclaredError) { checked.next }
raise "failed cursor reopened" unless checked.to_a.empty?
units = d.units(4).map { |item| item.equal?(d::UNIT) }
bad = d.units(1)
first_unit = bad.next.equal?(d::UNIT)
io = error.call(d::IOError) { bad.next }
recovered = d.sequence(2).to_a
puts JSON.generate({snapshots: snapshots, first: first, factory: factory, step: step,
  units: units, first_unit: first_unit, io: io, recovered: recovered, state: File.read("state")})
