"""Behavioral coverage for persistent, answer-driven practice. No provider calls."""

import asyncio
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from deepinterview_agent import practice
from deepinterview_agent.api import practice as routes
from deepinterview_agent.app import create_app
from deepinterview_agent.core.adapters.mock import MockLLM
from deepinterview_agent.practice_models import (
    PracticeConfig,
    PracticeDecision,
    PracticeFeedback,
    PracticeFinding,
    PracticeReply,
)


def deps(llm=None, path="unused.sqlite3"):
    return SimpleNamespace(
        llm=llm or MockLLM(), settings=SimpleNamespace(practice_db_path=str(path))
    )


def config(**changes):
    return PracticeConfig(mode="project", role="Backend engineer", level="mid", **changes)


def answer(session, text="I used Redis to reduce repeated database queries.", action="answer"):
    return PracticeReply(
        action=action,
        text=text,
        expected_revision=session.revision,
        request_id=f"request_{session.revision:08d}",
    )


class Model:
    def __init__(self, *results):
        self.results = list(results)
        self.calls = []

    async def complete_json(self, **kwargs):
        self.calls.append(kwargs)
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        return result


def decision(action="probe", question="How did you invalidate stale entries?", ids=None):
    return PracticeDecision(action=action, question=question, evidence_turn_ids=ids or [2])


@pytest.mark.parametrize("mode", ["general", "technical", "behavioral", "project"])
def test_start_without_resume_or_job_description(mode):
    session = practice.create_session(
        PracticeConfig(mode=mode, role="Engineer", level="junior"), deps()
    )
    assert session.engine == "demo"
    assert len(session.turns) == 1
    assert session.config.resume == session.config.job_description == ""


def test_resume_mode_requires_real_resume_and_topics_are_trimmed():
    with pytest.raises(practice.InputError):
        practice.create_session(PracticeConfig(mode="resume", role="Engineer", level="mid"), deps())
    session = practice.create_session(config(topics=[" Redis ", "Redis", "SQL"]), deps())
    assert session.topics == ["Redis", "SQL"]


def test_demo_follows_redis_claim_and_keeps_verbatim_answer():
    session = practice.create_session(config(), deps())
    asyncio.run(practice.reply(session, answer(session), deps()))
    assert "bottleneck" in session.turns[-1].text
    assert session.turns[1].text == "I used Redis to reduce repeated database queries."
    assert session.turns[-1].kind == "followup"


def test_next_question_depends_on_answer_not_a_fixed_resume_list():
    session = practice.create_session(config(), deps())
    asyncio.run(
        practice.reply(session, answer(session, "I resolved a conflict in my team."), deps())
    )
    assert "personally" in session.turns[-1].text
    assert "bottleneck" not in session.turns[-1].text


def test_model_receives_latest_answer_and_optional_context():
    model = Model(decision())
    session = practice.create_session(config(resume="Built a payments API."), deps(model))
    asyncio.run(practice.reply(session, answer(session), deps(model)))
    payload = json.loads(model.calls[0]["user"])
    assert payload["conversation"][-1]["text"].startswith("I used Redis")
    assert payload["configuration"]["resume"] == "Built a payments API."
    assert session.turns[-1].text == "How did you invalidate stale entries?"


def test_concise_answer_can_advance_using_model_selected_question():
    model = Model(decision("advance", "How would you partition writes under load?"))
    session = practice.create_session(config(), deps(model))
    asyncio.run(practice.reply(session, answer(session, "O(1)."), deps(model)))
    assert session.topic_index == 1
    assert session.turns[-1].text == "How would you partition writes under load?"


def test_long_answer_does_not_automatically_raise_difficulty():
    model = Model(decision(question="Why is that operation safe under concurrent writes?"))
    session = practice.create_session(config(), deps(model))
    asyncio.run(practice.reply(session, answer(session, "An incorrect claim. " * 100), deps(model)))
    assert session.topic_index == 0
    assert session.turns[-1].kind == "followup"


def test_invalid_evidence_and_repeated_questions_advance():
    model = Model(decision(ids=[999]))
    session = practice.create_session(config(), deps(model))
    asyncio.run(practice.reply(session, answer(session), deps(model)))
    assert session.topic_index == 1
    assert not practice.allow_probe(0, "HOW did it work?!", ["How did it work?"])


def test_followup_budget_advances_without_losing_earlier_answers():
    session = practice.create_session(config(), deps())
    for i in range(4):
        asyncio.run(
            practice.reply(session, answer(session, f"I used Redis for project {i}."), deps())
        )
    assert session.topic_index == 1
    assert session.probe_depth == 0
    assert len([t for t in session.turns if t.kind == "followup"]) == 3
    assert len([t for t in session.turns if t.kind == "answer"]) == 4


def test_explicit_skip_and_finish_do_not_become_scored_answers():
    model = Model()
    session = practice.create_session(config(), deps(model))
    asyncio.run(practice.reply(session, answer(session, "skip this question"), deps(model)))
    assert session.topic_index == 1
    asyncio.run(practice.reply(session, answer(session, "end the interview"), deps(model)))
    assert session.status == "complete"
    assert not [t for t in session.turns if t.kind == "answer"]
    assert model.calls == []


def test_duration_limit_saves_final_answer_without_another_model_call():
    model = Model()
    session = practice.create_session(config(), deps(model))
    session.started_at = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
    asyncio.run(practice.reply(session, answer(session), deps(model)))
    assert session.status == "complete"
    assert session.turns[-2].kind == "answer"
    assert not model.calls


def test_sqlite_survives_reopening_and_rejects_stale_updates(tmp_path):
    path = str(tmp_path / "interviews.sqlite3")
    store = practice.PracticeStore(path)
    session = practice.create_session(config(), deps())
    store.create(session)
    restored, _ = practice.PracticeStore(path).load(session.id)
    assert restored == session
    restored.revision = 1
    store.save(restored, 0, "request_123")
    with pytest.raises(practice.ConflictError):
        store.save(restored, 0, "request_456")
    assert practice.PracticeStore(path).load(session.id)[1] == "request_123"


def test_feedback_uses_complete_exchange_and_filters_unsupported_evidence():
    result = PracticeFeedback(
        summary="Discuss consistency in more depth.",
        score=3,
        strengths=[
            PracticeFinding(title="Ownership", detail="Described personal work.", turn_ids=[2])
        ],
        gaps=[PracticeFinding(title="Unsupported", detail="Invented evidence.", turn_ids=[999])],
        drills=[],
    )
    model = Model(decision(), result)
    session = practice.create_session(config(), deps(model))
    asyncio.run(practice.reply(session, answer(session), deps(model)))
    asyncio.run(practice.reply(session, answer(session, "I set a TTL.", "finish"), deps(model)))
    report = asyncio.run(practice.feedback(session, deps(model)))
    assert report.strengths[0].turn_ids == [2]
    assert report.gaps == []
    payload = json.loads(model.calls[-1]["user"])
    assert len(payload["conversation"]) == len(session.turns)
    assert any("invalidate" in t["text"] for t in payload["conversation"])


def test_demo_feedback_never_invents_a_grade():
    session = practice.create_session(config(), deps())
    asyncio.run(practice.reply(session, answer(session), deps()))
    report = asyncio.run(practice.feedback(session, deps()))
    assert report.score is None
    assert report.strengths == report.gaps == []
    assert "rule-based demo" in report.summary


def test_model_session_never_silently_becomes_demo():
    session = practice.create_session(config(), deps(Model()))
    with pytest.raises(RuntimeError, match="no longer configured"):
        asyncio.run(practice.reply(session, answer(session), deps()))


@pytest.fixture
def client(tmp_path, monkeypatch):
    bundle = deps(path=tmp_path / "practice.sqlite3")
    monkeypatch.setattr(routes, "build_deps", lambda: bundle)
    with TestClient(create_app()) as instance:
        yield instance


def test_api_full_flow_retry_and_reopen(client):
    response = client.post("/api/practice", json=config().model_dump())
    assert response.status_code == 200
    initial = response.json()
    path = f"/api/practice/{initial['id']}"
    body = {
        "action": "answer",
        "text": "I used Redis to cache product lookups.",
        "expected_revision": 0,
        "request_id": "unique_request_01",
    }
    first = client.post(f"{path}/reply", json=body)
    assert first.status_code == 200
    duplicate = client.post(f"{path}/reply", json=body)
    assert duplicate.json() == first.json()
    stale = client.post(f"{path}/reply", json={**body, "request_id": "unique_request_02"})
    assert stale.status_code == 409
    ended = client.post(
        f"{path}/reply",
        json={"action": "finish", "expected_revision": 1, "request_id": "unique_request_03"},
    )
    assert ended.json()["status"] == "complete"
    report = client.post(f"{path}/feedback")
    assert report.json()["feedback_status"] == "ready"
    assert report.json()["feedback"]["score"] is None
    assert client.get(path).json() == report.json()


def test_api_failure_preserves_saved_state_and_accepts_retry(client, monkeypatch):
    model = Model(RuntimeError("provider failed"), decision())
    bundle = deps(model, routes.store().path)
    monkeypatch.setattr(routes, "build_deps", lambda: bundle)
    initial = client.post("/api/practice", json=config().model_dump()).json()
    path = f"/api/practice/{initial['id']}"
    body = {
        "action": "answer",
        "text": "I used Redis.",
        "expected_revision": 0,
        "request_id": "retryable_request",
    }
    assert client.post(f"{path}/reply", json=body).status_code == 503
    assert client.get(path).json()["revision"] == 0
    assert client.post(f"{path}/reply", json=body).status_code == 200


def test_api_validates_inputs_and_unknown_sessions(client):
    assert client.get("/api/practice/missing").status_code == 404
    assert (
        client.post(
            "/api/practice", json={**config().model_dump(), "duration_min": 999}
        ).status_code
        == 422
    )
    initial = client.post("/api/practice", json=config().model_dump()).json()
    path = f"/api/practice/{initial['id']}"
    assert client.post(f"{path}/feedback").status_code == 409
    assert (
        client.post(
            f"{path}/reply",
            json={
                "action": "answer",
                "text": " ",
                "expected_revision": 0,
                "request_id": "blank_answer",
            },
        ).status_code
        == 422
    )
