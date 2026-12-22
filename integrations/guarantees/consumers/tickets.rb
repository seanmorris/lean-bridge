require "lean_bridge/owned_aggregates"

API = LeanBridge::OwnedAggregates
Check = API::InputChecks
borrow = API.respond_to?(:transfer_ticket)

def reject(status)
  yield
  raise "expected status #{status}"
rescue API::LeanBridgeError => error
  raise unless error.status == status
end

def bundle(ticket)
  API::Bundle.new(primary: ticket, spare: API::Some.new(ticket), peers: [ticket],
                  history: [], payload: API::Payload.new(count: -1, bytes: "abc".b))
end

original = API.new_ticket(42, "shipment")
kept = original.retain
duplicate = original.dup
raise unless Check.retain_ticket(original).nil?
Thread.new { reject(5) { Check.retain_ticket(original) } }.value
raise unless Check.retain_ticket(original).nil?
seed = API.new_ticket(7, "parcel")
if borrow
  view = API.retain_ticket(original)
  child = API.retain_ticket(view)
  reject(1) { Check.transfer_ticket(view) }
  [Check, API].each do |client|
    reject(1) { client.mixed_ticket(original, duplicate) }
    reject(1) { client.mixed_ticket(view, original) }
  end
  Check.transfer_ticket(original)
  raise if duplicate.closed? || API.serial(child.get) != 42
  API.transfer_ticket(original).with do |moved|
    raise unless original.closed? && duplicate.closed? && child.closed? && view.closed?
    raise unless API.serial(moved.get) == 42 && API.serial(kept.get) == 42
  end
  reject(4) { Check.retain_ticket(child) }
  [view, child].each(&:close)
  [:arg2, API.method(:bundle).parameters.fetch(2).last].each do |selector|
    API.copy_value([], parameter_of: [:bundle, selector]).with do |empty|
      Check.move_array(empty)
      raise if empty.closed?
    end
  end
  box = API.copy_value(bundle(seed.get))
  operation = :move_record
else
  [Check, API].each do |client|
    reject(1) { client.bundle(original, nil, [duplicate], [], bundle(original).payload) }
  end
  raise if duplicate.closed? || API.serial(original) != 42
  API.retain_ticket(original).with do |moved|
    raise unless original.closed? && duplicate.closed?
    raise unless API.serial(moved) == 42 && API.serial(kept) == 42
  end
  box = bundle(seed)
  operation = :callback_record
end

sentinel = RuntimeError.new("client error")
escaped, retained = [], []
fail_once = lambda do |record|
  raise unless (borrow ? box : seed).closed?
  escaped << record.primary.dup
  retained << record.primary.retain
  raise unless API.serial(record.primary) == 7
  reject(1) { Check.echo_record(record) } unless borrow
  raise sentinel
end
raise unless Check.public_send(operation, box, fail_once).nil?
raise unless escaped.empty? && !(borrow ? box : seed).closed?
begin
  API.public_send(operation, box, fail_once)
  raise "lost callback error"
rescue RuntimeError => error
  raise unless error.equal?(sentinel)
end
raise unless escaped.length == 1 && escaped.first.closed?
raise unless API.serial(retained.first) == 7
reject(4) { Check.echo_record(box) }
reject(4) { Check.retain_ticket(original) }
reject(4) { API.retain_ticket(original) }
API.new_ticket(9, "bad reply").with do |source|
  input = borrow ? API.copy_value(bundle(source.get)) : bundle(source)
  count = 0
  wrong = lambda do |_|
    count += 1
    "not a bundle"
  end
  Check.public_send(operation, input, wrong)
  raise unless count.zero?
  begin
    API.public_send(operation, input, wrong)
    raise "invalid callback reply accepted"
  rescue TypeError
    raise unless count == 1 && (borrow ? input : source).closed?
  ensure
    input.close if borrow
  end
end
API.new_ticket(12, "recovery").with { |fresh| Check.retain_ticket(fresh) }
box.close if borrow
[original, duplicate, kept, seed, *escaped, *retained].each(&:close)
puts "ok"
