# Architecture

Gauntlet separates hostile evaluation, prompt versioning, tool execution, webhook simulation, and operator review.

```mermaid
flowchart LR
  persona[Hostile persona] --> runner[Eval runner]
  prompt[Versioned prompt] --> runner
  runner --> tools[Retell-shaped tool runtime]
  tools --> store[Local JSON lab store]
  runner --> results[Pass or fail evidence]
  inbound[Inbound call theater] --> webhooks[call ended and analyzed webhooks]
  webhooks --> outbound[On-call technician briefing]
  outbound --> store
  console[Operator console] --> store
```

## Boundaries

- `src/lib/evals/` owns hostile scenario execution and scoring.
- `src/lib/tools/` owns deterministic tool behavior for booking, lookup, transfer, and notification paths.
- `src/lib/retell/` shapes webhook and function payloads without requiring a live phone number.
- `src/app/api/` exposes lab state, eval execution, voice, functions, and webhook endpoints.
- `src/app/gauntlet`, `src/app/studio`, and `src/app/console` are operator surfaces.

## Failure handling

The seeded v11 prompt intentionally fails the gas/CO scenario so the patch-and-rerun loop is visible. Local eval execution mutates the JSON lab store; it must not be pointed at production state.
