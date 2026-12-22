"""HTTP API for the web client."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import datetime

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool

from bid_tracker.api.schemas import DashboardOut, MatchOut
from bid_tracker.catalog import Importer, Snapshot, import_from_secop
from bid_tracker.default_settings import DEFAULT_SETTINGS
from bid_tracker.domain.matching import rank
from bid_tracker.secop.mapper import COLOMBIA


def create_app(importer: Importer = import_from_secop) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.snapshot = await run_in_threadpool(importer)
        yield

    app = FastAPI(title="Bid tracker", lifespan=lifespan)

    @app.get("/api/dashboard")
    def dashboard(request: Request) -> DashboardOut:
        snapshot: Snapshot = request.app.state.snapshot
        opportunities = snapshot.open_at(datetime.now(COLOMBIA))
        return DashboardOut(
            refreshed_at=snapshot.refreshed_at,
            open_count=len(opportunities),
            matches=[MatchOut.model_validate(match) for match in rank(opportunities, DEFAULT_SETTINGS)],
        )

    return app
