"""Exemplar: a contract. The one home of a shape more than one layer uses. Replace it with the first real
contract and keep the form: a frozen dataclass, and a parser that turns untrusted input into it or says why not."""
from dataclasses import dataclass


@dataclass(frozen=True)
class GreetingRequest:
    name: str
    at: str


@dataclass(frozen=True)
class Greeting:
    text: str


def parse_greeting_request(data: dict) -> GreetingRequest | str:
    name = str(data.get("name") or "").strip()
    if not name:
        return "name is required"
    if len(name) > 80:
        return "name is longer than 80 characters"
    return GreetingRequest(name=name, at=str(data.get("at")))
