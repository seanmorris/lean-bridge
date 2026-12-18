require 'lean_bridge/structured'
api = LeanBridge::Structured
[0, (1 << 130) + 7].each do |n|
  seed = api::Payload.new(text: 'seed', rows: [], count: n, nested: nil)
  other = api::Payload.new(text: 'other', rows: [], count: n + 1, nested: nil)
  seen = []
  replace = lambda do |rows|
    raise 'incorrect callback argument' unless rows[1].nil? && rows.first.value.count == rows.last.value.count
    seen << rows.first.value.count
    [api::Some.new(other), nil]
  end
  raise 'incorrect callback result' unless api.call_nested_alias(seed, &replace) == 'other<none>'
  caught = []
  api.make_nested_alias(seed).with do |held|
    [-> { held.call([seed]) }, -> { api.call_nested_alias(seed) { [other] } }].each do |operation|
      begin
        operation.call
        raise 'bare payload crossed the optional boundary'
      rescue TypeError => error
        raise unless error.message.include?('Some')
        caught << error.class
      end
    end
    out = held.call([api::Some.new(other), nil])
    raise 'incorrect closure result' unless out[1].nil? && out.last.value.count == n
    plain = api.call_nested_plain(seed, &replace)
    recovered = api.call_nested_alias(seed, &replace)
    raise 'incorrect control counts' unless seen == [n, n, n] && caught == [TypeError, TypeError]
    puts [n, out.first.value.count, caught.length, plain, recovered].join(',')
  end
end
