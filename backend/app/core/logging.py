import logging
import sys

import structlog


def configure_logging(debug: bool = False) -> None:
    """Configure structured JSON logging with secret-safe processor."""
    level = logging.DEBUG if debug else logging.INFO

    def redact_sensitive_fields(_logger: object, _method: str, event_dict: dict) -> dict:
        sensitive_keys = {"password", "token", "access_token", "refresh_token", "api_key", "secret", "authorization"}
        for key in list(event_dict.keys()):
            if any(s in key.lower() for s in sensitive_keys):
                event_dict[key] = "[REDACTED]"
        return event_dict

    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.processors.add_log_level,
            structlog.processors.TimeStamper(fmt="iso", utc=True),
            redact_sensitive_fields,
            structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(level),
        context_class=dict,
        logger_factory=structlog.PrintLoggerFactory(file=sys.stdout),
        cache_logger_on_first_use=True,
    )


def get_logger(name: str) -> structlog.stdlib.BoundLogger:
    return structlog.get_logger(name)
