require 'lean_bridge/callbacksubtypes'
Api = LeanBridge::Callbacksubtypes
wide = 2**130 + 7
seen = []
invoke = ->(reply,fallback) {
  Api.call_host(Api.with_recovery(->(v) { seen << v; reply },fallback))
}
value = invoke.call(wide,1)
rejected = 0
[[wide,0,1],[0,1,2]].each do |reply,fallback,before|
  begin
    invoke.call(reply,fallback); raise 'accepted zero'
  rescue Api::LeanBridgeError => e
    raise unless e.status == 1 && seen.length == before
    rejected += 1
  end
end
recovered = invoke.call(1,1)
raise unless value == wide && recovered == 1 && seen == [1]*3
puts ['subtype',seen.first,value,rejected,recovered,seen.length].join(',')
