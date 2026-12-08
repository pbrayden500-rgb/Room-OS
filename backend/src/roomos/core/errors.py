"""Errors that reach API clients as `ApiErrorBody` (`{code, message}`)."""

from __future__ import annotations

from ..models.contracts import ApiErrorBody, ErrorCode

#: HTTP status for each error code (docs/API_CONTRACT.md §4).
HTTP_STATUS: dict[str, int] = {
    "invalid": 422,
    "unsupported": 422,
    "state_unknown": 409,
    "conflict": 409,
    "not_found": 404,
    "forbidden": 403,
    "unauthenticated": 401,
    "rate_limited": 429,
    "offline": 503,
    "hub_offline": 503,
    "timeout": 504,
    "rejected": 422,
}


class ApiError(Exception):
    def __init__(self, code: ErrorCode, message: str, retry_after_s: int | None = None) -> None:
        super().__init__(message)
        self.code: ErrorCode = code
        self.message = message[:240]
        self.retry_after_s = retry_after_s

    @property
    def body(self) -> ApiErrorBody:
        return ApiErrorBody(code=self.code, message=self.message)

    @property
    def status(self) -> int:
        return HTTP_STATUS.get(self.code, 400)


def not_found(what: str) -> ApiError:
    return ApiError("not_found", what)


def invalid(message: str) -> ApiError:
    return ApiError("invalid", message)
