# ADR 0002: Treat prompt edits as versioned operational state

## Decision

Prompt changes are stored as versions and evaluated as operational changes rather than edited in place.

## Consequences

A reviewer can compare the intentional v11 failure with the v12 patch. The local JSON store is not a production version-control or approval system.

## Alternatives rejected

In-place prompt editing was rejected because it erases the evidence needed to explain what changed and why.
