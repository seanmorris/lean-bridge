require "lean_bridge/callbacksubtypes"

API = LeanBridge::Callbacksubtypes
Checked = API::Checked

def rejects(code, argument, path)
  yield
  raise "missing rejection: #{code}"
rescue Checked::ValidationError => error
  raise unless error.status == 1
  raise unless error.issue == Checked::Issue.new(:rejected, argument, code, path, nil, nil)
  raise unless error.issue.frozen? && error.issue.path.frozen? && error.issue.path.all?(&:frozen?)
end

calls = []
reply = lambda do |number|
  calls << number
  API.make_closure(0).with { |nested| raise unless nested.call(number) == 1 }
  calls.length == 1 ? 0 : number + 1
end
bad = API.with_recovery(reply, 0)
factory = Checked::CallHostInput
issue = factory.try_create(bad)
raise unless issue == Checked::Issue.new(:rejected, 0, "validation.callback.recovery", ["recovery"], nil, nil)
rejects(issue.code, 0, issue.path) { API.call_host(bad) }
rejects(issue.code, 0, issue.path) { factory.create(bad) }
ready = factory.create(API.with_recovery(reply, 1))
raise unless calls.empty?
rejects("validation.callback.result", 0, ["result"]) { ready.call }
raise unless calls == [1] && ready.call == 2 && calls == [1, 1]

sentinel = ArgumentError.new("application error")
begin
  factory.create(API.with_recovery(->(_) { raise sentinel }, 1)).call
  raise "lost callback exception"
rescue ArgumentError => error
  raise unless error.equal?(sentinel)
end
[reply, API.with_recovery(5, 1), API.with_recovery(reply, true)].each do |wrong|
  raise unless factory.try_create(wrong).kind == :conversion
end
raise unless calls.length == 2
begin
  Class.instance_method(:allocate).bind_call(factory).call
  raise "forged input"
rescue TypeError
end

mixed = Checked::MakeMixedClosureInput.create(0).call
mixed.with do |fn|
  rejects("validation.closure.argument", 1, []) { fn.call(9, 0) }
  raise unless fn.call(9, 4) == 4
end
raise unless mixed.closed?
begin
  mixed.call(9, 4)
  raise "closed closure"
rescue API::LeanBridgeError => error
  raise if error.is_a?(Checked::ValidationError)
end

Checked::MakeContainerClosureInput.create(0).call.with do |nested|
  rejects("validation.closure.argument", 0, [1, "value"]) { nested.call([nil, API::Some.new(0)]) }
  raise unless nested.call([API::Some.new(1)]).nil?
end
reason = +"first"
callback = ->(_) { API::Ok.new(API::Some.new(2)) }
wrapped = API.with_recovery(callback, API::Err.new(reason))
input = Checked::CallHostContainerInput.create(wrapped)
reason.force_encoding("ASCII-8BIT").replace("\xff".b)
raise unless Checked::CallHostContainerInput.try_create(wrapped).kind == :conversion
raise unless input.call.value.value == 2
puts "ok"
