"""HTTP API for the web client."""

from datetime import datetime

from fastapi import FastAPI, HTTPException, status

from bid_tracker.api.schemas import CriterionOut, DashboardOut, DecisionIn, MatchOut, OpportunityOut, SettingsSchema
from bid_tracker.config import open_store
from bid_tracker.domain.matching import rank
from bid_tracker.secop.mapper import COLOMBIA
from bid_tracker.store import Store


def create_app(store: Store | None = None) -> FastAPI:
    store = store or open_store()
    app = FastAPI(title="IO Bid")

    @app.get("/api/dashboard")
    def dashboard() -> DashboardOut:
        stored = {item.opportunity.id: item for item in store.open_opportunities(datetime.now(COLOMBIA))}
        matches = rank((item.opportunity for item in stored.values()), store.settings())
        return DashboardOut(
            refreshed_at=store.last_import_at(),
            open_count=len(stored),
            matches=[
                MatchOut(
                    opportunity=OpportunityOut.model_validate(match.opportunity),
                    score=match.score,
                    criteria=[CriterionOut.model_validate(criterion) for criterion in match.criteria],
                    matched_keywords=list(match.matched_keywords),
                    decision=stored[match.opportunity.id].decision,
                    is_new=stored[match.opportunity.id].is_new,
                )
                for match in matches
            ],
        )

    @app.put("/api/opportunities/{opportunity_id}/decision", status_code=status.HTTP_204_NO_CONTENT)
    def decide(opportunity_id: str, body: DecisionIn) -> None:
        if not store.decide(opportunity_id, body.decision):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown opportunity")

    @app.get("/api/settings")
    def read_settings() -> SettingsSchema:
        return SettingsSchema.model_validate(store.settings())

    @app.put("/api/settings")
    def save_settings(body: SettingsSchema) -> SettingsSchema:
        store.save_settings(body.to_domain())
        return body

    return app
