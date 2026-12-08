require 'lean_bridge/callbackcheckedrecords'
Api = LeanBridge::Callbackcheckedrecords
wide = 2**130 + 7
seen = []
interval = ->(lo,hi) { Api::Interval.new(lo: lo, hi: hi) }
invoke = ->(reply) {
  visit = ->(v) {
    raise unless v.instance_variables.sort == [:@hi, :@lo]
    seen << [v.lo,v.hi]; reply
  }
  Api.call_host(Api.with_recovery(visit,interval.call(1,1)))
}
width = invoke.call(interval.call(wide,2*wide))
begin
  invoke.call(interval.call(wide,wide-1)); raise 'accepted reversed interval'
rescue Api::LeanBridgeError
  rejected = 1
end
recovered = invoke.call(interval.call(wide,wide))
raise unless seen == [[1,3]]*3 && width == wide && recovered == 0
puts ['record',*seen.first,width,rejected,recovered,seen.length].join(',')
