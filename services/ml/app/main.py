"""FastAPI internal ML microservice for SVARA AI (ONNX Runtime CPU)."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException

from app.aspect_engine import AspectEngine
from app.embedding_engine import EmbeddingEncoder, OnnxEmbeddingEngine
from app.schemas import (
    AnalyzeSentimentRequest,
    AnalyzeSentimentResponse,
    DiscoverAspectsRequest,
    DiscoverAspectsResponse,
    HealthResponse,
    UnitPredictionPayload,
)
from app.sentiment_engine import OnnxSentimentEngine, SentimentPredictor

_parents = Path(__file__).resolve().parents
DEFAULT_MODELS_DIR = (_parents[3] if len(_parents) > 3 else Path("/")) / "models"


def create_app(
    *,
    models_dir: Path | None = None,
    embedding_engine: EmbeddingEncoder | None = None,
    sentiment_engine: SentimentPredictor | None = None,
) -> FastAPI:
    resolved_dir = Path(models_dir or os.environ.get("SVARA_MODELS_DIR") or DEFAULT_MODELS_DIR)
    state: dict[str, Any] = {
        "embedding": embedding_engine,
        "sentiment": sentiment_engine,
        "aspect": AspectEngine(embedding_engine) if embedding_engine is not None else None,
    }

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if state["embedding"] is None:
            state["embedding"] = OnnxEmbeddingEngine(resolved_dir)
        if state["aspect"] is None:
            state["aspect"] = AspectEngine(state["embedding"])
        if state["sentiment"] is None:
            state["sentiment"] = OnnxSentimentEngine(resolved_dir)
        yield

    app = FastAPI(
        title="SVARA AI ML Engine",
        version="0.1.0",
        lifespan=lifespan,
    )

    @app.get("/health", response_model=HealthResponse)
    def health() -> HealthResponse:
        emb = state.get("embedding")
        sent = state.get("sentiment")
        loaded = emb is not None and sent is not None
        return HealthResponse(
            status="ok" if loaded else "loading",
            models_loaded=loaded,
            embedding_model=emb.model_id if emb is not None else "",
            sentiment_mode=sent.mode if sent is not None else "",
            sentiment_models=sent.model_ids if sent is not None else [],
        )

    @app.post("/ml/discover-aspects", response_model=DiscoverAspectsResponse)
    def discover_aspects(payload: DiscoverAspectsRequest) -> DiscoverAspectsResponse:
        aspect_engine: AspectEngine | None = state.get("aspect")
        if aspect_engine is None:
            raise HTTPException(status_code=503, detail="Aspect engine is not initialized")
        return aspect_engine.discover_aspects(
            payload.rows,
            min_aspects=payload.min_aspects,
            max_aspects=payload.max_aspects,
        )

    @app.post("/ml/analyze-sentiment", response_model=AnalyzeSentimentResponse)
    def analyze_sentiment(payload: AnalyzeSentimentRequest) -> AnalyzeSentimentResponse:
        aspect_engine: AspectEngine | None = state.get("aspect")
        sentiment_engine_obj: SentimentPredictor | None = state.get("sentiment")
        if aspect_engine is None or sentiment_engine_obj is None:
            raise HTTPException(status_code=503, detail="ML engines are not initialized")

        assignments = aspect_engine.assign_aspects(
            payload.units,
            payload.aspects,
            similarity_threshold=payload.similarity_threshold,
        )
        sentiments = sentiment_engine_obj.predict([u.text for u in payload.units])

        predictions = [
            UnitPredictionPayload(
                unit_id=unit.unit_id,
                source_row_number=unit.source_row_number,
                unit_index=unit.unit_index,
                text=unit.text,
                aspect_id=assign.aspect_id,
                aspect_name=assign.aspect_name,
                aspect_similarity=assign.similarity,
                sentiment=sent["sentiment"],
                confidence=sent["confidence"],
                probabilities=sent["probabilities"],
            )
            for unit, assign, sent in zip(payload.units, assignments, sentiments, strict=True)
        ]
        return AnalyzeSentimentResponse(
            predictions=predictions,
            model_info=sentiment_engine_obj.model_info(),
        )

    return app


app = create_app()
