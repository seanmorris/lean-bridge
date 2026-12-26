# Each case records what the installed binding did, including unexpected success.
require "json"

def observe(name)
  result = yield
  [name, result]
rescue StandardError => error
  # LeanBridgeError is the public constant, not the internal class name.
  if defined?(LeanBridge::OwnedAggregates) && error.instance_of?(LeanBridge::OwnedAggregates::LeanBridgeError)
    [name, ["LeanBridgeError", error.status]]
  else
    [name, error.class.name]
  end
end

def interval_checks
  require "lean_bridge/intervals"
  api = LeanBridge::Intervals
  checked = api::Checked
  input = checked::WidthInput
  valid = api::Interval.new(lo: 3, hi: 10)
  invalid = api::Interval.new(lo: 10, hi: 3)
  [
    observe("width.parameter") { api.method(:width).parameters.first.last },
    observe("width.ordinary") { api.width(valid) },
    observe("width.order") { api.width(invalid) },
    observe("width.equal") { input.create(api::Interval.new(lo: 3, hi: 3)).call },
    observe("width.boolean") { input.try_create(api::Interval.new(lo: true, hi: 3)).kind },
    observe("widths.endpoint") do
      issue = checked::WidthsInput.try_create([[valid], [invalid]])
      [issue.code, issue.argument, issue.path]
    end,
    observe("width.forged") { Class.instance_method(:allocate).bind_call(input).call },
    observe("width.recovery") { input.create(valid).call }
  ]
end

def ticket_checks
  require "lean_bridge/owned_aggregates"
  api = LeanBridge::OwnedAggregates
  check = api::InputChecks
  borrow = api.respond_to?(:transfer_ticket)
  ticket = api.new_ticket(42, "audit")
  alias_ticket = ticket.dup
  copy = ticket.retain
  rows = [
    observe("retain_ticket.parameter") { check.method(:retain_ticket).parameters.first.last },
    observe("retain_ticket.type") { check.retain_ticket(42) },
    observe("retain_ticket.check") { check.retain_ticket(ticket) },
    observe("transfer.alias") do
      if borrow
        check.mixed_ticket(ticket, alias_ticket)
      else
        check.bundle(ticket, nil, [alias_ticket], [], api::Payload.new(count: 1, bytes: "".b))
      end
    end,
    observe("transfer.recovery") { api.serial(borrow ? ticket.get : ticket) }
  ]
  moved = borrow ? api.transfer_ticket(ticket) : api.retain_ticket(ticket)
  rows << observe("transfer.moved") { api.serial(borrow ? moved.get : moved) }
  rows << observe("retain_ticket.expired") { check.retain_ticket(alias_ticket) }
  rows << observe("retain_ticket.copy") { api.serial(borrow ? copy.get : copy) }
  rows
ensure
  [ticket, alias_ticket, copy, moved].each { |value| value&.close }
end

puts JSON.generate(INTERVAL_MODE ? interval_checks : ticket_checks)
