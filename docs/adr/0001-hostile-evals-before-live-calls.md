# ADR 0001: Run hostile evals before live calls

## Decision

Safety-relevant caller behavior is tested through deterministic hostile personas before any live phone number or customer tenant is attached.

## Consequences

The lab can prove regression control for known failure modes. It cannot prove safety for unseen real-world behavior, so live rollout still needs monitoring and narrow blast radius.

## Alternatives rejected

Prompt-only review was rejected because polite transcript inspection misses tool-use, fee, routing, and escalation failures.
