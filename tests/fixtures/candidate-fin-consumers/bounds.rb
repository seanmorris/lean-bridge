# An independent application call through the installed Ruby API.
require "lean_bridge/reviewedcallbacks"
api = LeanBridge::Reviewedcallbacks
scale, count = api.scaler(3), api.counter(8)
begin
  raise "valid digits" unless (0...10).map { |i| scale.call(i) } == (0...30).step(3).to_a
  [10, 2**200].each do |i|
    begin
      scale.call(i)
      raise "accepted #{i} as Fin 10"
    rescue RangeError => error
      raise unless error.message == "arg0 is not below its Fin 10 bound"
    end
    raise "lost recovery" unless scale.call(9) == 27
  end
  raise "Lean result" unless [0, 1, 2, 10, 2**200].map { |i| count.call(i) } == [8, 9, 0, 8, 4]
  tiles = api.tiles(api::UNIT)
  begin
    (0...5).each { |i| raise "valid field" unless tiles.call([api::Tile.new(digit: i, count: 2)]) == 100*i+2 }
    begin
      tiles.call([api::Tile.new(digit: 5, count: 2)])
      raise "accepted 5 as Tile.digit"
    rescue RangeError => error
      raise unless error.message == "arg0[0].digit is not below its Fin 5 bound"
    end
    raise "lost field recovery" unless tiles.call([api::Tile.new(digit: 4, count: 2)]) == 402
  ensure
    tiles.close
  end
  seen = []
  total = api.visit(proc { |i| seen << i; i })
  raise "host arguments" unless total == 10 && seen == [0, 1, 2, 3, 4]
ensure
  count.close
  scale.close
end
puts "fin-bounds:10:2:2:8,9,0,8,4:0,1,2,3,4"
