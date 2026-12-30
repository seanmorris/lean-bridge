import Tests.DumpRoundTrip
def main : IO Unit := do
  Tests.reportSuite (← Tests.DumpRoundTrip.collectTests)
