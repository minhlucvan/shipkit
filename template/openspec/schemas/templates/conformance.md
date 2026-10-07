# Conformance

How any implementation proves it fits the contract. The suite is written before the first implementation exists.

## The suite

<The behaviours every implementation must show, as tests in `@{{project}}/testkit` that take an implementation factory. One line per behaviour, including the negative cases.>

## The reference implementation

<An in-memory implementation that passes the suite. Consumers' tests use it until the real implementation lands.>

## How an implementation plugs in

<The one line a change adds to run the suite against its implementation.>

## Implementations that must conform

<The changes (ids) that depend on this contract change. A contract change nobody conforms to is reported by the tracker.>
