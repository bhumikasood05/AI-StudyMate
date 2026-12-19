"""FastAPI dependencies. Tests can override `get_gen` to inject a fake AI provider."""
from .services.generation import get_generator


def get_gen():
    return get_generator()
