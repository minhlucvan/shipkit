"""Exemplar: a test. Written first, against the contract; one behaviour per test, named as the behaviour."""
import unittest

from app.contracts.greeting import GreetingRequest, parse_greeting_request
from app.core.greeting import greet


class GreetingTest(unittest.TestCase):
    def test_greets_by_the_part_of_the_day(self):
        self.assertEqual(greet(GreetingRequest("An", "2026-01-01T08:00:00Z")).text, "Good morning, An.")
        self.assertEqual(greet(GreetingRequest("An", "2026-01-01T20:00:00Z")).text, "Good evening, An.")

    def test_a_request_without_a_name_is_refused_with_the_reason(self):
        self.assertEqual(parse_greeting_request({"name": " "}), "name is required")
