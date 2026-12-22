require "lean_bridge/mutualcheckedrecords"

API = LeanBridge::Mutualcheckedrecords
Check = API::Checked

def packet(value, mode = 1, link = nil)
  API::Envelope.new(value: value, mode: mode, next_: link)
end

edge = packet(90)
saved = Check::FirstInput.create(edge)
raise unless API.first(edge) == 91
issue = Check::SecondInput.try_create(edge)
raise unless issue == Check::Issue.new(:rejected, 0, "validation.rejected", ["value"], nil, nil)
begin
  Check::SecondInput.instance_method(:call).bind_call(saved)
  raise "accepted an input from another operation"
rescue TypeError
end
raise unless saved.call == 91 && saved.call == 91

bad = [nil, API::Some.new(packet(100))]
raise unless Check::GroupsInput.try_create(bad) ==
  Check::Issue.new(:rejected, 0, "validation.rejected", [1, "value", "value"], nil, nil)
raise unless Check::FirstInput.try_create(packet(0, 2)) ==
  Check::Issue.new(:rejected, 0, "validation.rejected", [], nil, nil)
raise unless Check::FirstInput.try_create(packet(1, -1)) ==
  Check::Issue.new(:conversion, 0, nil, ["mode"], nil, nil)
raise unless Check::FirstInput.try_create(packet(true)) ==
  Check::Issue.new(:conversion, 0, nil, ["value"], nil, nil)

outer = packet(1, 1, API::Some.new(API::Step::More.new(packet: packet(40, 3))))
begin
  Check::FirstInput.create(outer)
  raise "invalid mode accepted"
rescue Check::ValidationError => error
  path = ["next", "value", "more", "packet", "mode"]
  raise unless error.issue == Check::Issue.new(:rejected, 0, "validation.fin", path, "3", nil)
  raise unless error.issue.frozen? && error.issue.path.frozen? && error.issue.bound.frozen?
end

values = [nil, API::Some.new(packet(40))]
expected = [nil, API::Some.new(packet(42))]
raise unless API.echo_groups(values) == expected
snapshot = Check::EchoGroupsInput.create(values)
values[1] = nil
snapshot.call.clear
raise unless snapshot.call == expected
puts "ok"
