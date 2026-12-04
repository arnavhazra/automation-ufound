# Security policy

## Reporting

Email security concerns to work.arvhaz@gmail.com with the affected route and a reproduction. Do not attach customer call recordings, phone numbers, Retell webhook secrets, AI Gateway keys, or client operational data.

## Scope

Gauntlet is a deterministic internal lab for voice-agent failure modes. The zero-key path does not place calls, send messages, or contact customer systems. Optional live voice and Retell webhook verification require explicit secrets. A production deployment must add authenticated workspaces, tenant isolation, provider signature verification, retention controls, consent handling, and audit review.

## Boundary

Passing hostile lab scenarios is evidence about the tested prompt and tool runtime only. It is not proof that a live phone agent is safe, compliant, or ready for customer traffic.
