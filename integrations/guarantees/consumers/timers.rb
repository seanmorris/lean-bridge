require "lean_bridge/timers"
API = LeanBridge::Timers

raise unless API.method(:later).parameters == [[:req, :n]]
begin
  API.start_checked(true, false, "start")
  raise "missing failure at start"
rescue API::DeclaredError => error
  raise unless error.payload == "start"
end
raise unless API.start_checked(false, true, "result").await == API::Err.new("result")
raise unless API.start_checked(false, false, "abc").await == API::Ok.new(3)
begin
  API.start_io(true)
  raise "missing IO failure"
rescue API::IOError => error
  raise unless error.declaration == "Timers.startIO"
end
raise unless API.start_io(false).await == 47
task = API.later(2)
raise unless task.cancel && !task.cancel
begin
  task.await
  raise "cancelled task gave an answer"
rescue API::Cancelled
end
stream = API.series(10, 4, 2, false, false, false, "step")
raise unless stream.next == API::Ok.new(10) && stream.next == API::Err.new("step")
begin
  stream.next
  raise "missing stream failure"
rescue API::StepError => error
  raise unless error.payload == "step"
end
raise if stream.close
raise unless API.compute("hello").with { |work| work.await } == "hello!"
puts "ok"
