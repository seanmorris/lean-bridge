# Exercise both original clients with their hosted ownership observer and the installed native broker.
require "rbconfig"
observer = <<~'RUBY'
  gem "tariff-quotes", "=1.0.0"
  require "lean_bridge/tariff_quotes"
  load "./observer.rb"
  rt = LeanBridge::TariffQuotes.const_get(:Native, false).instance_variable_get(:@runtime)
  root = Gem.loaded_specs.fetch("tariff-quotes").full_gem_path
  libs = Dir[File.join(root, "lib/**/liblean_bridge_native.so")]
  raise "expected one broker" unless libs.one?
  DirectQuoteObserver.observe(ARGV.fetch(0), rt, Fiddle.dlopen(libs.first))
RUBY
["./application.rb", "./tickets.rb"].each do |client|
  system(RbConfig.ruby, "-e", observer, client, exception: true)
end
