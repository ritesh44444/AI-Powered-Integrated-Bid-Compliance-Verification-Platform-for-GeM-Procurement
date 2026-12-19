"""Wire types shared with frontend/src/contracts.ts."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field

Key = Literal["GSTN", "PAN_MCA21", "UDYAM", "EPFO", "ESIC", "DIGILOCKER", "DEBARMENT", "LOCAL_CONTENT", "OEM"]


class Rule(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")
    id: Key
    label: str
    weight: int = Field(ge=1, le=100)
    critical: bool
    applicable: bool
    comparator: str
    expected_value: str | int | float
    source_page: int | None = Field(ge=1)
    source_snippet: str


class Fact(BaseModel):
    field_name: str
    value: str | int | float
    document_id: str
    page: int = Field(ge=1)
    evidence_snippet: str
    confidence: float = Field(ge=0, le=1)
    extraction_method: Literal["text", "ocr", "manual"]


class Upload(BaseModel):
    document_id: str
    warnings: list[str]


class TenderUpload(Upload):
    rules: list[Rule]


class BidUpload(Upload):
    facts: list[Fact]


class Registry(BaseModel):
    source: Key
    simulated: Literal[True]
    request_id: str
    status: Literal["FOUND", "NOT_FOUND", "UNAVAILABLE"]
    checked_at: str
    verified_fields: dict[str, str]
    explanation: str


class Check(BaseModel):
    rule: Rule
    status: Literal["PASS", "FAIL", "MISSING", "UNKNOWN", "NOT_APPLICABLE"]
    reason: str
    recommendation: str
    evidence: list[Fact]
    registry: Registry | None


class Evaluation(BaseModel):
    id: str
    bidder_id: str
    rules_version: int
    score: float | None
    coverage: float | None
    risk: Literal["LOW", "MEDIUM", "HIGH"] | None
    provisional: bool
    checks: list[Check]
