inductive Growing (α : Type) where
  | leaf
  | more (tail : Growing (Array α))
