require "lean_bridge/variants"
API = LeanBridge::Variants
SignalType = API::Signal
def round_trip(current, events)
  packet = API::Packet.new(current: current, events: events, fallback: nil, modes: [])
  out = API.echo_nested(API::Nested::Packet.new(value: packet))
  raise "wrong type" unless out.instance_of?(API::Nested::Packet) && !out.value.equal?(packet)
  raise "wrong members" unless out.value.current == current && out.value.events == events
  out.value
end

data = SignalType::Data.new(count: 42, label: "a\0🌱")
if __EDGE__
  highest = SignalType::Data.new(count: 2**32-1, label: "max")
  lengths = [[], [data], [data,highest,data]].map { |events| round_trip(highest, events).events.size }
  raise "wrong lengths" unless lengths == [0,1,3]
  [[API::Mode::First.new, []], [data, [API::Mode::First.new]]].each do |current, events|
    begin
      round_trip(current, events)
    rescue TypeError
      raise "no recovery" unless round_trip(data, []).current.count == 42
    else
      raise "accepted a wrong variant in a packet member"
    end
  end
  puts "packet-events:#{lengths.join(',')};current:#{round_trip(highest, []).current.count};recovered:#{round_trip(data, []).current.count}"
else
  events = [SignalType::Idle.new, data]
  out = round_trip(data, events)
  events[0] = SignalType::Stopped.new
  raise "bad copy" unless out.events[0].instance_of?(SignalType::Idle) && out.current.label == "a\0🌱"
  puts "variants-packet:#{out.events.size}"
end
