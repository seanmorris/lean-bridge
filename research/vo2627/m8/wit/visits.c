static void visits(void) {
  const tally start=now();
  vo_view root=root_at(VO_TREE), copy=root;
  struct visit inner={.view=&root}, outer={.view=&root,.inner=&inner,.close=1};
  struct visit never={.view=&root};
  CHECK(vo_visit(rt,root,on_visit,&outer)==VO_OK);
  CHECK(outer.calls==1 && !inner.calls);
  CHECK(outer.busy==VO_BUSY && outer.kept);
  CHECK(outer.nested==VO_BUSY && outer.closed==VO_BUSY && same_token(root,copy));
  rejected+=3;
  tree_is(root,&f_tree);
  CHECK(!wit_fail_publish(rt));
  REFUSED(vo_retain(rt,root,&out),VO_ALLOC);
  CHECK(vo_owners(rt)==start.owners+1 && vo_live(rt)==start.live+1);
  CHECK(vo_close(rt,&root)==VO_OK);
  CHECK(steady(start));
  REFUSED(vo_visit(rt,copy,on_visit,&never),VO_STALE);
  CHECK(!never.calls);
}
