"""Exemplar: a rule. Pure: everything it needs from the outside (here, the time) is passed in."""
from datetime import datetime

from app.contracts.greeting import Greeting, GreetingRequest


def greet(req: GreetingRequest) -> Greeting:
    hour = datetime.fromisoformat(req.at.replace("Z", "+00:00")).hour
    part = "morning" if hour < 12 else "afternoon" if hour < 18 else "evening"
    return Greeting(text=f"Good {part}, {req.name}.")
