"""Pydantic request and response schemas for the internal SVARA ML service."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class FeedbackRowInput(BaseModel):
    source_row_number: int = Field(..., ge=1)
    text: str


class AnalysisUnitPayload(BaseModel):
    unit_id: str
    source_row_number: int
    unit_index: int
    text: str
    normalized_text: str


class CandidateAspectPayload(BaseModel):
    aspect_key: str
    name: str
    keywords: list[str]
    sample_texts: list[str]
    unit_count: int
    unit_ids: list[str]


class DiscoverAspectsRequest(BaseModel):
    rows: list[FeedbackRowInput] = Field(..., min_length=1)
    min_aspects: int = Field(default=3, ge=1, le=12)
    max_aspects: int = Field(default=8, ge=1, le=15)


class DiscoverAspectsResponse(BaseModel):
    units: list[AnalysisUnitPayload]
    candidate_aspects: list[CandidateAspectPayload]
    total_rows: int
    valid_units: int
    clustering_method: str


class ConfirmedAspectInput(BaseModel):
    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    keywords: list[str] = Field(default_factory=list)
    sample_texts: list[str] = Field(default_factory=list)


class UnitInput(BaseModel):
    unit_id: str = Field(..., min_length=1)
    source_row_number: int = Field(..., ge=1)
    unit_index: int = Field(..., ge=1)
    text: str = Field(..., min_length=1)


class AnalyzeSentimentRequest(BaseModel):
    units: list[UnitInput] = Field(..., min_length=1)
    aspects: list[ConfirmedAspectInput] = Field(default_factory=list)
    similarity_threshold: float = Field(default=0.22, ge=0.0, le=1.0)


class UnitPredictionPayload(BaseModel):
    unit_id: str
    source_row_number: int
    unit_index: int
    text: str
    aspect_id: str
    aspect_name: str
    aspect_similarity: float
    sentiment: str
    confidence: float
    probabilities: dict[str, float]


class AnalyzeSentimentResponse(BaseModel):
    predictions: list[UnitPredictionPayload]
    model_info: dict[str, Any]


class HealthResponse(BaseModel):
    status: str
    models_loaded: bool
    embedding_model: str
    sentiment_mode: str
    sentiment_models: list[str]
