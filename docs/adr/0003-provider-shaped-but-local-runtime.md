# ADR 0003: Keep provider-shaped payloads local by default

## Decision

Retell-shaped functions and webhook events are modeled locally so the dual-agent dispatch loop can be verified without a phone number or provider account.

## Consequences

Payload shape and state transitions are testable in a zero-key demo. Provider delivery, telephony audio quality, signature secrets, and production latency require separate live verification.

## Alternatives rejected

A credential-required walkthrough was rejected because external telephony state is not reproducible for portfolio review.
