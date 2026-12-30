"""Route the original fixture assertions through the installed typed WIT helpers."""
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
target = Path(sys.argv[1])
for folder,name in (("m4","copies"),("m5","dictionaries")):
    source = (ROOT/folder/"consumer.c").read_text()
    source = source.replace('#include <probe.h>', '#include "client.h"')
    first = '''
  CHECK(!probe_wasmtime_open(&session));'''
    if name=="dictionaries":
        # Preserve the original check of the invalidated session.
        first += '''
  CHECK(probe_open(PROBE_ABI,"disabled")==5);'''
    source = source.replace('int main(void) {','int main(void) {'+first)
    # WIT converts and clears the temporary native result before returning.
    if name=="copies":
        assert source.count("probe_live()==3")==2
        source = source.replace("probe_live()==3","!probe_live() && out._bridge_owner!=NULL")
    source = source[:source.index('  printf(')] + '''
  wit_counts stats;
  CHECK(!wit_observe(session,&stats));
  CHECK(stats.stores==stats.discarded && stats.posts+stats.traps==stats.stores);
  CHECK(stats.traps && stats.posts && !stats.native && !stats.slots);
  CHECK(!wit_dispose(&session) && !session);
  counts("''' + name + '''",checks,rejected,stats);
  return 0;
}
'''
    (target/(name+".c")).write_text(source)
source = (ROOT/"m6/live/consumer.c").read_text()
source = source.replace("#include <views.h>", '#include "view-client.h"')
# This public API rejects reentry for the entire duration of a Wasmtime call.
start = source.index("static void visits(void)")
end = source.index("static void passes(void)",start)
source = source[:start]+(HERE/"visits.c").read_text()+source[end:]
end = source.index("\tCHECK(vo_destroy(&rt) == VO_OK && rt == NULL);")
source = source[:end]+'''
    wit_counts c=stats(rt);
    CHECK(c.posts + c.traps == c.stores && c.discarded == c.stores);
    CHECK(c.imports == c.stores && c.rollbacks == 1 && !c.slots && !c.owners && !c.native);
    CHECK(vo_destroy(&rt) == VO_OK && rt == NULL);
    counts("views",checks,rejected,c);
    return 0;
}
'''
(target/"views.c").write_text(source)
