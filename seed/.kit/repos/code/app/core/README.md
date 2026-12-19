# core

Owns the product's rules: what is allowed, how values are computed, what happens next. Pure functions over
contracts: no network, disk, environment variables or clock. What a rule needs from the outside world is passed in.
Imports: contracts. Tested first: write the failing test against the contract, then the rule.
