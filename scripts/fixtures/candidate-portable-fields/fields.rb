gem 'tariff-quotes', '=1.0.0'
require 'lean_bridge/tariff_quotes'
Api = LeanBridge::TariffQuotes

def stale(status)
  yield
  raise 'expired callable accepted'
rescue Api::LeanBridgeError => e
  raise unless e.status == status
end

[0, 40, 2**32 - 2].each do |base|
  hits = []
  row = Api::TariffInput.new(quote: ->(n) { hits << n; 40 + n + hits.length })
  a = Api.apply_tariff_with_host_fields(row, 2)
  b = Api.apply_tariff_with_host_fields(row, 2)
  escaped = Api.echo_tariff_with_host_fields(row).quote
  begin
    stale(10) { escaped.call(2) }
  ensure
    escaped.close
  end
  raise unless [a, b, hits] == [43, 44, [2, 2]]

  marker = RuntimeError.new('reject')
  view = kept = nil
  source = Api.make_tariff(base).quote
  begin
    begin
      Api.visit_application_quote(source, ->(_q, _n) { raise marker }, 1)
      raise 'lost original failure'
    rescue RuntimeError => e
      raise unless e.equal?(marker)
    end
    visit = ->(q, n) { view = q; kept = q.retain; q.call(n) }
    incoming = Api.visit_application_quote(source, visit, 2)
  ensure
    source.close
  end
  stale(4) { view.call(1) }
  fallback = Api.make_tariff(800).quote
  begin
    retained = kept.call(3)
    choose = ->(n) { raise unless n == 9; kept }
    staged = Api.staged_quote(Api.with_recovery(choose, fallback), 9, 4)
    raise unless [incoming, retained, staged] == [2, 3, 4].map { |n| (base + n) % 2**32 }
    puts [base, a, b, hits.length, incoming, retained, staged].join(',')
  ensure
    kept.close; fallback.close
  end
end
