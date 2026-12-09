require "lean_bridge/aliases"
API = LeanBridge::Aliases
def change(count)
  packet = API::Packet.new(count: count, text: "a\0🌱", rows: [[1,2]], maybe: nil, outcome: API::Err.new("kept"))
  out = API.change_packet(packet)
  raise "bad copy" unless !out.equal?(packet) && packet.count == count && out.rows == [[1,2]] && out.text == packet.text
  raise "lost outcome" unless out.outcome.value == "kept"
  out.count
end

if __EDGE__
  values = [0, 2**32-2, 2**32-1].map { |n| change(n) }
  raise "wrong boundaries" unless values == [1,4294967295,0]
  [[-1, RangeError], [2**32, RangeError], ["41", TypeError]].each do |bad, kind|
    begin
      change(bad)
    rescue kind
      raise "no recovery" unless change(41) == 42
    else
      raise "accepted invalid aliased packet count"
    end
  end
  puts "alias-count:#{values.join(',')};recovered:#{change(41)}"
else
  values = [change(41),change(7)]
  raise "wrong record" unless values == [42,8]
  puts "aliases-packet:#{values.size}"
end
