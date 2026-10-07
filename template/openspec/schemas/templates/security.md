# Security

What a caller may reach through these tools, and what a result may never carry. A tool that reads across
workspaces or returns a credential is a defect, not a trade-off.

## Scope minimality

| Tool | Scope | Why nothing narrower serves it |
|---|---|---|
| | | |

## Results never carry a secret

<The fields a result may hold, what is redacted, and the check that holds it. "The handler is careful" is a gap,
not a design.>

## Injection-safe envelope

<How untrusted content (a task body, a wiki page, a vendor payload) reaches the model: as data in a typed field,
never as instructions. Name the check that holds it.>

## Refusals and audit

<Every refusal the tool returns, the audit row it writes, and whether the caller can retry.>
