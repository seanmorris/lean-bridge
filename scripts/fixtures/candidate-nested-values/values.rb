require "lean_bridge/nestedcheckedrecords"

[0, (1 << 130) + 7].each do |n|
  packets = LeanBridge::Nestedcheckedrecords.produce_array(n)
  raise "wrong packet count" unless packets.size == 2
  raise "wrong fields" unless packets.all? { |p| p.instance_variables.sort == [:@digit, :@word] }
  puts [n, packets[0].digit, packets[0].word, packets[1].digit, packets[1].word].join(",")
end
