"""Conversational practice contracts, mirrored by shared/src/practice.ts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PracticeConfig(Contract):
    mode: Literal["general", "technical", "behavioral", "project", "resume"]
    role: str = Field(min_length=2, max_length=100)
    level: Literal["intern", "junior", "mid", "senior", "staff", "principal"]
    topics: list[str] = Field(default_factory=list, max_length=8)
    duration_min: int = Field(default=15, ge=5, le=45)
    resume: str = Field(default="", max_length=20000)
    job_description: str = Field(default="", max_length=12000)


class PracticeTurn(Contract):
    id: int = Field(ge=1)
    role: Literal["interviewer", "candidate"]
    text: str
    topic_index: int = Field(ge=0)
    kind: Literal["question", "followup", "clarification", "answer", "skip", "closing"]
    created_at: str


class PracticeFinding(Contract):
    title: str = Field(min_length=1, max_length=120)
    detail: str = Field(min_length=1, max_length=1000)
    turn_ids: list[int] = Field(max_length=12)


class PracticeDrill(Contract):
    title: str = Field(min_length=1, max_length=120)
    prompt: str = Field(min_length=1, max_length=1000)
    guidance: str = Field(min_length=1, max_length=2000)


class PracticeFeedback(Contract):
    summary: str = Field(min_length=1, max_length=2000)
    score: float | None = Field(ge=0, le=5)
    strengths: list[PracticeFinding] = Field(max_length=6)
    gaps: list[PracticeFinding] = Field(max_length=6)
    drills: list[PracticeDrill] = Field(max_length=6)


class PracticeSession(Contract):
    id: str
    config: PracticeConfig
    status: Literal["active", "complete"]
    engine: Literal["demo", "model"]
    turns: list[PracticeTurn]
    topics: list[str]
    topic_index: int
    probe_depth: int
    revision: int
    started_at: str
    feedback: PracticeFeedback | None
    feedback_status: Literal["pending", "ready", "unavailable"]


class PracticeReply(Contract):
    action: Literal["answer", "skip", "finish"]
    text: str = Field(default="", max_length=6000)
    expected_revision: int = Field(ge=0)
    request_id: str = Field(min_length=8, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")


class PracticeDecision(Contract):
    action: Literal["probe", "clarify", "advance", "finish"]
    question: str = Field(min_length=1, max_length=600)
    evidence_turn_ids: list[int] = Field(max_length=12)
