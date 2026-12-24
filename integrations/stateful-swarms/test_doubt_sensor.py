"""Tests of the doubt sensor with the project's own boards, loops and runner. No model is called.

    STATEFUL_SWARMS=<a checkout with the sensor in place> python -m unittest discover -s integrations/stateful-swarms

Without a checkout they are skipped. The tests that need the tool itself run when SWARM_DOUBT_COMMAND is set.
"""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

if os.getenv("STATEFUL_SWARMS"):
    sys.path.insert(0, os.environ["STATEFUL_SWARMS"])
try:
    import src.loop as loop
    import src.swarm as swarm
    from src import doubt_sensor as sensor
    from src.loop.state import Board, Source
    from src.swarm.blackboard import Blackboard
    from src.swarm.models import Document, DocumentStatus, ModelResult, Task
    from src.swarm.obligations import build_synthesis_obligations
    from src.swarm.synthesis_packet import build_synthesis_packet
except ImportError as e:
    if os.getenv("STATEFUL_SWARMS"):
        raise
    raise unittest.SkipTest(f"needs a checkout of Stateful Swarms with the sensor in place ({e})")

DEPOSIT = "The Tenant shall pay a deposit of five thousand dollars ($50,000) within thirty (45) days of receipt."
PAPERS = {
    "lease.md": f"# Lease\n\n{DEPOSIT}\n",
    "costs.md": "| Item | Amount |\n|---|---|\n| Experts | $412,000 |\n| Travel | $38,500 |\n| Total | $540,500 |\n",
}


def rows(*lines):
    return [{"file": "costs.md", "at": at, "quote": quote} for at, quote in lines]


# what the tool says about these papers
REPORT = {"doubts": [
    {
        "rule": "words-digits", "grade": "proved",
        "title": "The words say five thousand, the digits say $50,000", "shown": "words: $5,000; digits: $50,000",
        "exhibits": [{"file": "lease.md", "at": "line 3", "quote": DEPOSIT}],
        "proof": {"figures": {"w": {"exhibit": 0, "raw": "five thousand"}, "d": {"exhibit": 0, "raw": "$50,000"}}},
    },
    {
        "rule": "words-digits", "grade": "proved",
        "title": "The words say thirty, the digits say 45", "shown": "words: 30; digits: 45",
        "exhibits": [{"file": "lease.md", "at": "line 3", "quote": DEPOSIT}],
        "proof": {"figures": {"w": {"exhibit": 0, "raw": "thirty"}, "d": {"exhibit": 0, "raw": "45"}}},
    },
    {
        "rule": "formula", "grade": "if", "loose": False,
        "title": 'The lines add up to $450,500, but "Total" says $540,500',
        "shown": "$412,000 + $38,500 = $450,500, not $540,500",
        "premise": "The total is meant to add up the lines above it.",
        "exhibits": rows(
            ("line 5", "Total | $540,500"), ("line 3", "Experts | $412,000"), ("line 4", "Travel | $38,500"),
        ),
        "proof": {"stated": "a", "formula": "b+c", "figures": {
            "a": {"exhibit": 0, "raw": "$540,500"}, "b": {"exhibit": 1, "raw": "$412,000"},
            "c": {"exhibit": 2, "raw": "$38,500"},
        }},
    },
]}
TITLES = [d["title"] for d in REPORT["doubts"]]


class Caller:
    """Answers every prompt with an empty object and keeps the prompts."""

    def __init__(self):
        self.prompts = []

    def complete(self, prompt, **_):
        self.prompts.append(prompt)
        return ModelResult(text="{}", tokens_input=1, tokens_output=1, tokens_total=2, model="none", latency_ms=0)


def switched(on=True):
    return patch.dict(os.environ, {"SWARM_ENABLE_DOUBT_SENSOR": "1" if on else ""})


class Sensor(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.paths = [self.folder / name for name in PAPERS]
        for path in self.paths:
            path.write_text(PAPERS[path.name], encoding="utf-8")

    def board(self):
        b = Board(instruction="Summarize the papers.")
        for p in self.paths:
            b.add_source(Source(id=p.name, name=p.name, path=str(p)))
        return b

    def documents(self):
        return [Document(id=p.name, name=p.name, text=PAPERS[p.name], metadata={"path": str(p)}) for p in self.paths]

    # --- the board of src/loop ---

    def test_every_contradiction_opens_a_target_with_its_quotes(self):
        b = self.board()
        said = sensor.seed(b, REPORT)
        self.assertEqual(said, {"doubts": 3, "opened": 3, "rules": ["formula", "words-digits"]})
        self.assertEqual([t.materiality for t in b.targets], ["high", "high", "medium"])
        for t, title in zip(b.targets, TITLES):
            self.assertIn(title, t.need)
            bound = b.claims_for_target(t)
            self.assertEqual({c.kind for c in bound}, {"observation", "contradiction"})
            self.assertTrue(all(c.verified and c.confidence == 1.0 for c in bound))
        b._validate_snapshot_graph()

    def test_a_contradiction_speaks_against_the_stated_figure(self):
        b = self.board()
        sensor.seed(b, REPORT)
        last = [c for c in b.claims if c.kind == "contradiction"][-1]
        self.assertEqual([b.find_claim(i).evidence for i in last.contradicts_refs], ["Total | $540,500"])
        self.assertEqual(len(last.support_refs), 3)

    def test_two_contradictions_about_one_passage_share_its_claim(self):
        b = self.board()
        sensor.seed(b, REPORT)
        quotes = [c for c in b.claims if c.evidence == DEPOSIT]
        self.assertEqual(len(quotes), 1)
        self.assertEqual(quotes[0].target_refs, [t.id for t in b.targets[:2]])

    def test_a_limit_keeps_the_board_from_flooding(self):
        b = self.board()
        with patch.dict(os.environ, {"SWARM_DOUBT_LIMIT": "1"}):
            sensor.seed(b, REPORT)
        self.assertEqual((len(b.targets), sum(c.kind == "contradiction" for c in b.claims)), (1, 3))

    def test_weak_doubts_stay_off_the_board(self):
        b = self.board()
        weak = [{**REPORT["doubts"][0], "grade": "argued"}, {**REPORT["doubts"][2], "loose": True}]
        self.assertEqual(sensor.seed(b, {"doubts": weak})["doubts"], 0)
        self.assertEqual((b.targets, b.claims), ([], []))

    # --- the blackboard of src/swarm ---

    def test_a_contradiction_reaches_the_synthesis_as_an_open_issue(self):
        documents = [DocumentStatus(id=p.name, name=p.name, source_path=str(p)) for p in self.paths]
        b = Blackboard(task_instruction="Summarize the papers.", documents=documents)
        sensor.seed(b, REPORT)
        self.assertEqual([(e.type, e.status, e.verified) for e in b.entries], [("gap", "active", True)] * 3)
        self.assertEqual([(s.type, s.origin_entry) for s in b.signals], [("question", e.id) for e in b.entries])
        caller = Caller()
        build_synthesis_obligations(b, {}, caller)
        for title in TITLES:
            self.assertIn(title, caller.prompts[0])
        rows = build_synthesis_packet([{"entry_ids": [e.id], "summary": e.content} for e in b.entries], b)
        self.assertEqual([r["open_issue_only"] for r in rows], [True] * 3)

    def test_two_wrong_totals_in_one_file_are_two_questions(self):
        b = Blackboard()
        first, title = REPORT["doubts"][2], 'The lines add up to $120,000, but "Total" says $130,000'
        sensor.seed(b, {"doubts": [first, {**first, "title": title}]})
        self.assertEqual(len(b.signals), 2)

    # --- both ways of running, and the runner ---

    def run_loop(self):
        idle = {
            "seed_targets": None, "triage_sources": None, "bulk_extract_frontier": {},
            "finalize_bulk_extraction": None, "plan_synthesis": {"sections": []}, "synthesize": "memo",
            "write_final_state": None, "reframe_ledger": None, "maintain_ledger": None, "blackboard_audit": None,
            "auto_bind": {}, "execute_actions": {},
            "controller_decide": {"converge": True, "converge_reason": "done", "actions": []},
        }
        task = Task(instruction="Summarize the papers.", documents=self.documents())
        with patch.multiple(loop, **{k: (lambda *_, _v=v, **__: _v) for k, v in idle.items()}):
            return loop.run_loop(task, Caller())[1]

    def run_swarm(self):
        task = Task(instruction="Summarize the papers.", documents=self.documents())
        return swarm.run_swarm(task, Caller(), max_iterations=1, min_iterations=1)[1]

    def test_both_ways_of_running_call_it_once_and_only_when_it_is_on(self):
        with patch.object(sensor, "examine", return_value=REPORT) as tool:
            with switched(False):
                self.assertEqual(self.run_loop().targets, [])
                self.assertFalse(any("debt_type:doubt" in e.tags for e in self.run_swarm().entries))
            self.assertEqual(tool.call_count, 0)
            with switched():
                self.assertEqual([t.proposed_by for t in self.run_loop().targets], [sensor.NAME] * 3)
                self.assertEqual(sum("debt_type:doubt" in e.tags for e in self.run_swarm().entries), 3)
            self.assertEqual([c.args[0] for c in tool.call_args_list], [self.paths] * 2)

    def runner(self):
        try:
            from src import runner
        except ImportError:  # readers of Word and Excel files and the client for Gemini are not needed here
            absent = ("docx", "docx.shared", "src.ingestion", "src.providers.gemini")
            with patch.dict(sys.modules, {name: MagicMock() for name in absent}):
                from src import runner
        return runner

    def test_the_runner_checks_the_finished_work(self):
        runner = self.runner()
        task, out = self.folder / "area" / "task", self.folder / "out"
        (task / "documents").mkdir(parents=True)
        for name, text in PAPERS.items():
            (task / "documents" / name).write_text(text, encoding="utf-8")
        data = {"instructions": "Summarize the papers.", "deliverables": {"memo": "memo.md"}}
        (task / "task.json").write_text(json.dumps(data), encoding="utf-8")
        stubs = {
            "GeminiCaller": lambda **_: Caller(), "run_swarm": lambda *_, **__: ("The memo.", Blackboard()),
            "extract_artifact_texts": lambda *_: {}, "finalize_survival_trace": lambda *_: None,
        }
        documents = [
            Document(id=n, name=n, text=t, metadata={"path": str(task / "documents" / n)}) for n, t in PAPERS.items()
        ]
        slip = {"title": "a slip of the memo"}
        with patch.multiple(runner, discover_documents=lambda *_: documents, **stubs), switched():
            with patch.object(sensor, "examine", return_value={**REPORT, "draft": {"doubts": [slip]}}) as tool:
                self.assertIsNone(runner.run_single_task(task, out).error)
        self.assertEqual(tool.call_args.kwargs["draft"].name, "memo.md")
        report = json.loads((out / "area" / "task" / "doubt_report.json").read_text(encoding="utf-8"))
        self.assertEqual((report["memo.md"]["slips"], len(report["memo.md"]["open"])), ([slip], 3))

    # --- what can go wrong ---

    def test_nothing_that_goes_wrong_ends_a_run(self):
        with patch.dict(os.environ, {"SWARM_DOUBT_COMMAND": "no-such-command"}):
            b = self.board()
            said = sensor.seed(b)
            self.assertEqual((said["doubts"], b.targets, len(b.events)), (0, [], 1))
            self.assertIn("error", sensor.check(self.paths, self.paths[:1])["lease.md"])
        self.assertIn("error", sensor.seed(self.board(), {"doubts": [{"grade": "proved"}]}))

    def test_a_source_without_a_file_is_left_out(self):
        b = Board()
        b.add_source(Source(id="web", name="a page", kind="web", web_text="words"))
        with patch.object(sensor, "examine") as tool:
            self.assertEqual(sensor.seed(b)["doubts"], 0)
        self.assertEqual(tool.call_count, 0)

    def test_off_unless_asked_for(self):
        with patch.dict(os.environ):
            os.environ.pop("SWARM_ENABLE_DOUBT_SENSOR", None)
            self.assertFalse(sensor.enabled())

    # --- with the tool itself ---

    @unittest.skipUnless(os.getenv("SWARM_DOUBT_COMMAND"), "SWARM_DOUBT_COMMAND is not set")
    def test_the_stored_report_is_what_the_tool_says(self):
        def trimmed(d):
            quotes = [{k: x[k] for k in ("file", "at", "quote")} for x in d["exhibits"]]
            keys = ("rule", "grade", "loose", "title", "shown", "premise", "proof")
            return {**{k: d[k] for k in keys if k in d}, "exhibits": quotes}

        self.assertEqual([trimmed(d) for d in sensor.examine(self.paths)["doubts"]], REPORT["doubts"])

    @unittest.skipUnless(os.getenv("SWARM_DOUBT_COMMAND"), "SWARM_DOUBT_COMMAND is not set")
    def test_a_slip_in_the_finished_work_is_found(self):
        memo = self.folder / "memo.md"
        memo.write_text("Escrow is 15% x $12,050,000 = $1,875,000.\n", encoding="utf-8")
        r = sensor.check(self.documents(), [memo], self.folder)["memo.md"]
        self.assertEqual([d["title"] for d in r["slips"]], ["15% × $12,050,000 is $1,807,500, not $1,875,000"])
        self.assertEqual(len(r["open"]), 3)


if __name__ == "__main__":
    unittest.main()
