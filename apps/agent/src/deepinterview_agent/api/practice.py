"""Capability-addressed practice sessions. No public session-list endpoint."""

import asyncio
import logging

from fastapi import APIRouter, HTTPException

from .. import practice
from ..core.deps import build_deps
from ..practice_models import PracticeConfig, PracticeReply, PracticeSession

router = APIRouter()
log = logging.getLogger(__name__)


def store() -> practice.PracticeStore:
    return practice.PracticeStore(build_deps().settings.practice_db_path)


async def load(session_id: str) -> tuple[PracticeSession, str]:
    row = await asyncio.to_thread(store().load, session_id)
    if row is None:
        raise HTTPException(404, "Interview not found on this server.")
    return row


@router.post("/api/practice", response_model=PracticeSession)
async def create(config: PracticeConfig) -> PracticeSession:
    try:
        session = practice.create_session(config, build_deps())
    except practice.InputError as exc:
        raise HTTPException(422, str(exc)) from exc
    await asyncio.to_thread(store().create, session)
    return session


@router.get("/api/practice/{session_id}", response_model=PracticeSession)
async def get(session_id: str) -> PracticeSession:
    session, _ = await load(session_id)
    return session


@router.post("/api/practice/{session_id}/reply", response_model=PracticeSession)
async def reply(session_id: str, request: PracticeReply) -> PracticeSession:
    session, last_request = await load(session_id)
    if last_request == request.request_id:
        return session
    if request.expected_revision != session.revision:
        raise HTTPException(409, "This interview changed. Refresh before sending again.")
    revision = session.revision
    try:
        session = await practice.reply(session, request, build_deps())
        await asyncio.to_thread(store().save, session, revision, request.request_id)
    except practice.ConflictError as exc:
        # A concurrent duplicate is safe to replay; a different write conflicts.
        latest, request_id = await load(session_id)
        if request_id == request.request_id:
            return latest
        raise HTTPException(409, "Another answer was saved. Refresh to continue.") from exc
    except practice.InputError as exc:
        raise HTTPException(422, str(exc)) from exc
    except Exception as exc:
        log.exception("Practice next-turn generation failed")
        raise HTTPException(
            503, "The interviewer is unavailable. Your answer was not saved; retry."
        ) from exc
    return session


@router.post("/api/practice/{session_id}/feedback", response_model=PracticeSession)
async def feedback(session_id: str) -> PracticeSession:
    session, last_request = await load(session_id)
    if session.status != "complete":
        raise HTTPException(409, "Finish the interview before requesting feedback.")
    if session.feedback_status == "ready":
        return session
    revision = session.revision
    try:
        session.feedback = await practice.feedback(session, build_deps())
        session.feedback_status = "ready"
    except Exception:
        log.exception("Practice feedback failed")
        session.feedback_status = "unavailable"
    session.revision += 1
    try:
        await asyncio.to_thread(store().save, session, revision, last_request)
    except practice.ConflictError:
        session, _ = await load(session_id)
    return session
