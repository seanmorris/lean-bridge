# frozen_string_literal: true

# Scripts for the unload measurement. Run as `ruby unload.rb PACKAGE_ROOT MODE`.
#
# The Lean runtime keeps a thread. Unloading the package's libraries while
# the process lives can unmap code that thread is running, and the process
# then ends with a signal. Both modes do the same work and end normally.
# The harness runs each many times and counts the runs a signal ended.
#
#   client   the gem as it is: it never closes a library handle
#   closing  the control: the script closes both handles before it ends

require "vo_graph"

Views = VoGraph::Views
package = VoGraph::Package.new(ARGV.fetch(0))
tree = { kind: :leaf, n: 7 }
copied = VoGraph::Copies.new(package).call(:tree, tree) == tree
views = Views.new(package)
view = views.root(Views::TREE, tree)
read = views.snapshot(view, :tree) == tree
view.close
# The session is gone before anything is unloaded.
exit!(3) unless copied && read && views.destroy.zero?

if ARGV.fetch(1) == "closing"
  package.instance_variable_get(:@handles).each_value do |handle|
    handle.enable_close
    handle.close
  end
end
