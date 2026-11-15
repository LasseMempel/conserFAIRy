"""Schemas of system endpoints."""

from typing import Literal

from ninja import Schema


class HealthOut(Schema):
    status: Literal["ok"]
