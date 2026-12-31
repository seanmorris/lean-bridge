import assert from 'node:assert/strict'
// A caller can depend on a borrow's anchor position even when a review
// assigns a different local name to that parameter. Resolve before comparing.
export function signature(input) {
  const doc=structuredClone(input)
  const attestation=doc.producers[0].extensions
  assert.match(attestation['lean-lang.org/elaboration-sha256'],/^[0-9a-f]{64}$/)
  delete attestation['lean-lang.org/elaboration-sha256']
  function walk(value) {
    if(!value || typeof value!=='object') return
    if(value.documentation) delete value.documentation.summary
    for(const child of Object.values(value)) walk(child)
  }
  walk(doc)
  for(const d of doc.declarations) {
    const params=d.parameters.map(p=>p.name)
    assert.equal(params.length,new Set(params).size)
    if(d.result.lifetime?.anchor!=null) {
      const position=params.indexOf(d.result.lifetime.anchor)
      assert.ok(position>=0,d.name+' has an unknown anchor')
      d.result.lifetime.anchor=position
    }
    for (const [i,p] of d.parameters.entries()) p.name='arg'+i
    delete d.source.extensions['lean-lang.org/parameter-names']
  }
  return doc
}
