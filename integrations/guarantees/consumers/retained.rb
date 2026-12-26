require "lean_bridge/retained"
API = LeanBridge::Retained

raise unless API.method(:repeat_call).parameters == [[:req, :s], [:opt, :f], [:block, :block]]
calls = []
fn = API::RetainedCallback.new do |value|
  calls << value
  raise unless Thread.current == Thread.main && API.plain(41) == 42
  value + "!"
end
task = API.repeat_call("a", fn)
raise unless task.await == "a!!" && task.await == "a!!" && calls == ["a", "a!"]
raise unless fn.close && fn.closed?
begin
  API.repeat_call("bad", fn).await
  raise "called a closed callback"
rescue API::CallbackClosed
end
marker = RuntimeError.new("stop")
count = 0
begin
  API.repeat_call("first") { count += 1; raise marker }.await
  raise "lost callback exception"
rescue RuntimeError => error
  raise unless error.equal?(marker) && count == 1
end
raise unless API.repeat_call("b") { |s| s + "?" }.await == "b??"
puts "ok"
