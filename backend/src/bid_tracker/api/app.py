"""HTTP API for the web client."""

from collections.abc import Callable, Iterator, Mapping
from contextlib import contextmanager
from datetime import UTC, datetime
from typing import Annotated
from urllib.error import URLError

from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import Engine

from bid_tracker import texts
from bid_tracker.accounts import SESSION_LIFETIME, Accounts, User
from bid_tracker.api.schemas import (
    AlertsIn,
    CriterionOut,
    DashboardOut,
    DecisionIn,
    DocumentOut,
    InvitationCheckIn,
    InvitationIn,
    InvitationOut,
    MarketGroupOut,
    MatchOut,
    OpportunityOut,
    PassageOut,
    PlanCoverageOut,
    PlannedOut,
    PlannedPurchaseOut,
    PublishedFileOut,
    SettingsSchema,
    SignInIn,
    UserOut,
)
from bid_tracker.config import open_database
from bid_tracker.documents.catalog import PublishedFile, organize
from bid_tracker.documents.passages import find_passages
from bid_tracker.documents.reader import ReadDocument, UnreadableFile, read
from bid_tracker.documents.rup import profile_from_rup
from bid_tracker.domain.compliance import (
    Assessment,
    CompanyProfile,
    Consortium,
    Requirement,
    Source,
    assess,
    is_on_page,
)
from bid_tracker.domain.matching import rank
from bid_tracker.domain.models import Opportunity
from bid_tracker.market import Dimension, Market
from bid_tracker.secop.files import published_files
from bid_tracker.secop.mapper import COLOMBIA
from bid_tracker.store import Store, Workspace

MAX_UPLOAD_BYTES = 50_000_000
SESSION_COOKIE = "session"


def create_app(
    engine: Engine | None = None, list_files: Callable[[str], list[PublishedFile]] = published_files
) -> FastAPI:
    engine = engine or open_database()
    store, accounts = Store(engine), Accounts(engine)
    market = Market(engine)
    app = FastAPI(title="IO Bid")

    def signed_in(session: Annotated[str | None, Cookie()] = None) -> User:
        user = accounts.user_of(session, datetime.now(UTC)) if session else None
        if user is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, texts.SIGN_IN_NEEDED)
        return user

    def own_workspace(user: Annotated[User, Depends(signed_in)]) -> Workspace:
        return Workspace(engine, user.company_id, user.company_name)

    OwnWorkspace = Annotated[Workspace, Depends(own_workspace)]

    @app.post("/api/session", status_code=status.HTTP_204_NO_CONTENT)
    def sign_in(body: SignInIn, response: Response) -> None:
        session = accounts.sign_in(body.email, body.password, datetime.now(UTC))
        if session is None:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, texts.SIGN_IN_FAILED)
        _remember(response, session)

    @app.post("/api/invitation", status_code=status.HTTP_204_NO_CONTENT)
    def accept_invitation(body: InvitationIn, response: Response) -> None:
        session = accounts.accept(body.invitation, body.password, datetime.now(UTC))
        if session is None:
            raise HTTPException(status.HTTP_410_GONE, texts.INVITATION_INVALID)
        _remember(response, session)

    @app.post("/api/invitation/check")
    def check_invitation(body: InvitationCheckIn) -> InvitationOut:
        """Who invites and whom, before choosing a password. The secret stays out of the address and the logs."""
        invited = accounts.invited(body.invitation, datetime.now(UTC))
        if invited is None:
            raise HTTPException(status.HTTP_410_GONE, texts.INVITATION_INVALID)
        return InvitationOut.model_validate(invited)

    @app.get("/api/session")
    def current_user(user: Annotated[User, Depends(signed_in)]) -> UserOut:
        return UserOut.model_validate(user)

    @app.delete("/api/session", status_code=status.HTTP_204_NO_CONTENT)
    def sign_out(response: Response, session: Annotated[str | None, Cookie()] = None) -> None:
        if session:
            accounts.sign_out(session)
        response.delete_cookie(SESSION_COOKIE)

    @app.put("/api/session/alerts", status_code=status.HTTP_204_NO_CONTENT)
    def choose_alerts(body: AlertsIn, user: Annotated[User, Depends(signed_in)]) -> None:
        accounts.choose_alerts(user.id, body.alert_level)

    @app.get("/api/dashboard")
    def dashboard(workspace: OwnWorkspace) -> DashboardOut:
        stored = {item.opportunity.id: item for item in workspace.open_opportunities(datetime.now(COLOMBIA))}
        matches = rank((item.opportunity for item in stored.values()), workspace.settings())
        warnings = market.value_warnings(match.opportunity for match in matches)
        return DashboardOut(
            refreshed_at=store.last_import_at(),
            open_count=len(stored),
            matches=[
                MatchOut(
                    opportunity=_opportunity_out(match.opportunity, warnings),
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
    def decide(opportunity_id: str, body: DecisionIn, workspace: OwnWorkspace) -> None:
        if not workspace.decide(opportunity_id, body.decision):
            raise _unknown("opportunity")

    @app.get("/api/opportunities/{opportunity_id}/files", dependencies=[Depends(signed_in)])
    def files(opportunity_id: str) -> list[PublishedFileOut]:
        """What the entity published in SECOP. People download those files there."""
        try:
            found = organize(list_files(opportunity_id))
        except (URLError, TimeoutError) as error:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, texts.SECOP_UNAVAILABLE) from error
        return [PublishedFileOut.model_validate(file) for file in found]

    @app.get("/api/opportunities/{opportunity_id}/documents")
    def bid_documents(opportunity_id: str, workspace: OwnWorkspace) -> list[DocumentOut]:
        return [DocumentOut.of(document) for document in workspace.documents(opportunity_id)]

    @app.post("/api/opportunities/{opportunity_id}/documents")
    def add_bid_document(opportunity_id: str, file: UploadFile, workspace: OwnWorkspace) -> list[DocumentOut]:
        added = _read_upload(file)
        if not workspace.save_documents(added, opportunity_id):
            raise _unknown("opportunity")
        return [DocumentOut.of(document) for document in added]

    @app.delete("/api/opportunities/{opportunity_id}/documents/{name:path}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_bid_document(opportunity_id: str, name: str, workspace: OwnWorkspace) -> None:
        if not workspace.delete_document(name, opportunity_id):
            raise _unknown("document")

    @app.get("/api/opportunities/{opportunity_id}/passages")
    def passages(opportunity_id: str, workspace: OwnWorkspace) -> list[PassageOut]:
        """The pages of the bid's documents that deserve reading, and why."""
        return [PassageOut.model_validate(item) for item in find_passages(workspace.documents(opportunity_id))]

    @app.put("/api/opportunities/{opportunity_id}/requirements", status_code=status.HTTP_204_NO_CONTENT)
    def save_requirements(opportunity_id: str, body: list[Requirement], workspace: OwnWorkspace) -> None:
        if not workspace.save_requirements(opportunity_id, body):
            raise _unknown("opportunity")

    @app.get("/api/opportunities/{opportunity_id}/consortium")
    def read_consortium(opportunity_id: str, workspace: OwnWorkspace) -> Consortium:
        return workspace.consortium(opportunity_id)

    @app.put("/api/opportunities/{opportunity_id}/consortium", status_code=status.HTTP_204_NO_CONTENT)
    def save_consortium(opportunity_id: str, body: Consortium, workspace: OwnWorkspace) -> None:
        if not {partner.name for partner in body.partners} <= workspace.partners().keys():
            raise _unknown("partner")
        if not workspace.save_consortium(opportunity_id, body):
            raise _unknown("opportunity")

    @app.get("/api/opportunities/{opportunity_id}/assessment")
    def assessment(opportunity_id: str, workspace: OwnWorkspace) -> Assessment:
        pages = {document.name: document.pages for document in workspace.documents(opportunity_id)}

        def is_quoted(source: Source) -> bool:
            return is_on_page(source.quote, "".join(pages.get(source.document, ())[source.page - 1 : source.page]))

        return assess(workspace.requirements(opportunity_id), workspace.bidders(opportunity_id), is_quoted)

    @app.get("/api/company/profile")
    def read_profile(workspace: OwnWorkspace) -> CompanyProfile:
        return workspace.profile()

    @app.put("/api/company/profile")
    def save_profile(body: CompanyProfile, workspace: OwnWorkspace) -> CompanyProfile:
        workspace.save_profile(body)
        return body

    @app.post("/api/company/rup", dependencies=[Depends(signed_in)])
    def read_rup(file: UploadFile) -> CompanyProfile:
        """The profile a RUP certifies, for people to check. It is saved only when they send it back."""
        [document, *_] = _read_upload(file)
        with _explaining_unreadable_files():
            return profile_from_rup(document.pages)

    @app.get("/api/company/partners")
    def partners(workspace: OwnWorkspace) -> dict[str, CompanyProfile]:
        return workspace.partners()

    @app.put("/api/company/partners/{name:path}", status_code=status.HTTP_204_NO_CONTENT)
    def save_partner(name: str, body: CompanyProfile, workspace: OwnWorkspace) -> None:
        workspace.save_partner(name, body)

    @app.delete("/api/company/partners/{name:path}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_partner(name: str, workspace: OwnWorkspace) -> None:
        if not workspace.delete_partner(name):
            raise _unknown("partner")

    @app.get("/api/company/documents")
    def company_documents(workspace: OwnWorkspace) -> list[DocumentOut]:
        return [DocumentOut.of(document) for document in workspace.documents()]

    @app.post("/api/company/documents")
    def add_company_document(file: UploadFile, workspace: OwnWorkspace) -> list[DocumentOut]:
        added = _read_upload(file)
        workspace.save_documents(added)
        return [DocumentOut.of(document) for document in added]

    @app.delete("/api/company/documents/{name:path}", status_code=status.HTTP_204_NO_CONTENT)
    def delete_company_document(name: str, workspace: OwnWorkspace) -> None:
        if not workspace.delete_document(name):
            raise _unknown("document")

    @app.get("/api/market/bids", dependencies=[Depends(signed_in)])
    def market_bids(
        contract_type: Annotated[list[str] | None, Query()] = None,
        department: str | None = None,
        entity: str | None = None,
    ) -> list[OpportunityOut]:
        """The bids behind the open totals of a group."""
        bids = market.bids(datetime.now(COLOMBIA), contract_type or (), department, entity)
        warnings = market.value_warnings(bids)
        return [_opportunity_out(bid, warnings) for bid in bids]

    @app.get("/api/market/planned", dependencies=[Depends(signed_in)])
    def market_planned(
        contract_type: Annotated[list[str] | None, Query()] = None,
        department: str | None = None,
        entity: str | None = None,
        limit: Annotated[int, Query(ge=1, le=500)] = 100,
    ) -> PlannedOut:
        """The largest planned purchases, and how many entities have published their plan."""
        items = market.planned(limit, contract_type or (), department, entity)
        return PlannedOut(
            coverage=PlanCoverageOut.model_validate(coverage) if (coverage := market.coverage()) else None,
            purchases=[PlannedPurchaseOut.model_validate(item) for item in items],
        )

    @app.get("/api/market/{dimension}", dependencies=[Depends(signed_in)])
    def market_groups(
        dimension: Dimension,
        contract_type: Annotated[list[str] | None, Query()] = None,
        department: str | None = None,
        year: int | None = None,
    ) -> list[MarketGroupOut]:
        """Money awarded in competitive processes, and money in open bids, for each group."""
        groups = market.groups(dimension, datetime.now(COLOMBIA), contract_type or (), department, year)
        return [MarketGroupOut.model_validate(group) for group in groups]

    @app.get("/api/settings")
    def read_settings(workspace: OwnWorkspace) -> SettingsSchema:
        return SettingsSchema.model_validate(workspace.settings())

    @app.put("/api/settings")
    def save_settings(body: SettingsSchema, workspace: OwnWorkspace) -> SettingsSchema:
        workspace.save_settings(body.to_domain())
        return body

    return app


def _opportunity_out(bid: Opportunity, warnings: Mapping[str, str]) -> OpportunityOut:
    return OpportunityOut.model_validate(bid).model_copy(update={"value_warning": warnings.get(bid.id)})


def _remember(response: Response, session: str) -> None:
    """Out of reach for scripts, and never sent from other sites."""
    response.set_cookie(
        SESSION_COOKIE,
        session,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        secure=True,
        samesite="strict",
    )


def _read_upload(file: UploadFile) -> list[ReadDocument]:
    """Read the text of a file. The file itself is not kept."""
    content = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, texts.FILE_TOO_LARGE)
    with _explaining_unreadable_files():
        return read(file.filename or "", content)


@contextmanager
def _explaining_unreadable_files() -> Iterator[None]:
    try:
        yield
    except UnreadableFile as error:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error)) from error


def _unknown(thing: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, f"Unknown {thing}")
