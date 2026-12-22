require "lean_bridge/workers"
API = LeanBridge::Workers
class Leaf
  def read = 9
end

def rejects(kind)
  yield
  raise "expected #{kind}"
rescue kind => failure
  failure
end

box = Box.new(42)
stale = nil
API.bind_hosts(box: Box, leaf: Leaf) do
  raise unless API.method(:relay).parameters == [[:req, :b], [:opt, :f], [:block, :block]]
  raise unless API.method(:update).parameters == [[:req, :box], [:req, :value]]
  rejects(RangeError) { API.check_pair(box, 256) }
  raise unless API.send(:__live).zero?
  leaf = Leaf.new
  raise unless API.weak_echo(leaf).await.equal?(leaf) && API.read_leaf(leaf) == 9
  raise unless API.send(:__live).zero?
  owner = Fiber.current
  task = API.relay(box) do |original|
    raise unless original.equal?(box) && Fiber.current.equal?(owner)
    API.update(original, 43)
    original
  end
  Fiber.new { rejects(API::WrongContext) { task.await } }.resume
  raise unless task.await.equal?(box) && box.level == 43
  raise unless API.outcome(box).await.value.equal?(box)
  raise unless rejects(API::DeclaredError) { API.reject(box) }.payload.equal?(box)
  stream = API.open_cursor(box)
  raise unless stream.next.equal?(box)
  raise unless rejects(API::StepError) { stream.next }.payload.equal?(box)
  marker = RuntimeError.new("marker")
  raise unless rejects(RuntimeError) { API.relay(box) { raise marker }.await }.equal?(marker)
  raise unless API.fallback(box) { raise marker }.await.equal?(box)
  stale = API.relay(box) { raise "callback ran after binding closed" }
end
raise unless API.send(:__live).zero?
API.bind_hosts(box: Box, leaf: Leaf) do
  rejects(API::WrongContext) { stale.await }
  raise unless API.relay(box) { |b| b }.await.equal?(box)
end
puts "ok"
