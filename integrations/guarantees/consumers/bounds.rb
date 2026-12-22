require "lean_bridge/bounds"

API = LeanBridge::Bounds
Checked = API::Checked

def rejects(kind)
  yield
  raise "expected #{kind}"
rescue kind => error
  error
end

def check_limit(issue, index, bound, position)
  raise unless issue.is_a?(Checked::Issue) && issue.kind == :rejected
  raise unless issue.code == "validation.fin" && issue.path.empty?
  raise unless issue.argument == index && issue.bound == bound && issue.bound_argument == position
  raise unless issue.frozen? && issue.path.frozen? && issue.bound.frozen?
end

raise unless API.day(0) == 1 && Checked::DayInput.create(6).call == 7
rejects(RangeError) { API.day(7) }
check_limit(Checked::DayInput.try_create(7), 0, "7", nil)
rejects(RangeError) { API.seat(0, 0) }
check_limit(Checked::SeatInput.try_create(0, 0), 1, nil, 0)
raise unless Checked::SeatInput.try_create(-1, 0).kind == :conversion
raise unless Checked::SeatInput.try_create(4, 1.5).argument == 1
rejects(TypeError) { API.seat(4, 1.5) }

# The row size is the second argument. The printed number can be much larger.
rejects(RangeError) { API.ticket(100, 3, 3) }
error = rejects(Checked::ValidationError) { Checked::TicketInput.create(100, 3, 3) }
check_limit(error.issue, 2, nil, 1)
raise unless API.ticket(100, 3, 2) == 102

saved = Checked::SeatInput.create(4, 3)
rejects(TypeError) { saved.dup }
forged = Class.instance_method(:allocate).bind_call(Checked::SeatInput)
rejects(TypeError) { forged.call }
[1, 2, 7, 2**32, 2**70 + 1, 2**2048].each do |size|
  rejects(RangeError) { API.seat(size, size) }
  check_limit(Checked::SeatInput.try_create(size, size), 1, nil, 0)
  raise unless Checked::SeatInput.create(size, size - 1).call == size
  raise unless API.seat(size, size - 1) == size
end
GC.start
raise unless saved.call == 4
puts "ok"
