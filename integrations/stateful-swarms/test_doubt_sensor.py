"""python -m unittest test_doubt_sensor   (set STATEFUL_SWARMS to a clone of the repository to test against its real classes)"""
import importlib
import json
import os
import sys
import tempfile
import types
import unittest
from dataclasses import dataclass, field
from pathlib import Path

import doubt_sensor as sensor

HERE = Path(__file__).parent
os.environ.setdefault("SWARM_DOUBT_COMMAND", f"node {(HERE.parent.parent / 'bin' / 'doubt.js').as_posix()}")
PAPERS = {
    "lease.md": "# Lease\n\nThe Tenant shall pay each invoice within thirty (45) days of receipt.\n",
    "demand.md": "Back pay comes to 24 Team Leads x 8 hours x $12.50 x 52 weeks x 3 years = $1,497,600.\n",
}


def classes():
    """The repository's own boards when a clone is at hand, otherwise stand-ins with the fields the sensor uses."""
    clone = os.getenv("STATEFUL_SWARMS")
    if clone:
        sys.path.insert(0, clone)
        return importlib.import_module("src.loop.state"), importlib.import_module("src.swarm.blackboard")
    m = types.ModuleType("standin")
    sys.modules["standin"] = m

    @dataclass
    class Claim:
        id: str = ""; kind: str = ""; content: str = ""; source_doc: str = None; source_section: str = None; evidence: str = ""
        support_refs: list = field(default_factory=list); target_refs: list = field(default_factory=list); confidence: float = 0.6; verified: bool = None; created_by: str = ""

    @dataclass
    class Target:
        id: str = ""; need: str = ""; materiality: str = "medium"; status: str = "open"; proposed_by: str = "seed"; claim_refs: list = field(default_factory=list)

    @dataclass
    class Source:
        id: str = ""; name: str = ""; path: str = ""; text: str = ""

    @dataclass
    class Board:
        sources: list = field(default_factory=list); claims: list = field(default_factory=list); targets: list = field(default_factory=list); events: list = field(default_factory=list)

        def add_source(self, s): self.sources.append(s)
        def add_target(self, t): t.id = t.id or f"t{len(self.targets) + 1}"; self.targets.append(t)
        def log(self, kind, summary, detail=None): self.events.append((kind, summary))

        def add_claim(self, c):
            c.id = c.id or f"c{len(self.claims) + 1}"; self.claims.append(c)
            for t in self.targets:
                if t.id in c.target_refs: t.claim_refs.append(c.id)
            return True

    @dataclass
    class EntrySource: document: str = None; section: str = None; evidence: str = ""
    @dataclass
    class WorkerRecord: worker_id: str = ""; description: str = ""; iteration: int = 0
    @dataclass
    class Entry:
        id: str = ""; type: str = ""; content: str = ""; source: object = None; created_by: object = None; confidence: float = 0.5; verified: bool = None
        tags: list = field(default_factory=list); opens_questions: list = field(default_factory=list)

    @dataclass
    class Blackboard:
        documents: list = field(default_factory=list); entries: list = field(default_factory=list); iteration: int = 0
        def add_entry(self, e): self.entries.append(e)

    for c in (Claim, Target, Source, Board, EntrySource, WorkerRecord, Entry, Blackboard):
        c.__module__ = "standin"
        setattr(m, c.__name__, c)
    return m, m


loop, swarm = classes()


class Sensor(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.paths = []
        for name, text in PAPERS.items():
            self.paths.append(Path(self.folder.name, name))
            self.paths[-1].write_text(text, encoding="utf-8")

    def tearDown(self):
        self.folder.cleanup()

    def board(self):
        b = loop.Board()
        for p in self.paths:
            b.add_source(loop.Source(id=p.name, name=p.name, path=str(p)))
        return b

    def test_every_doubt_opens_a_target_with_its_quotes(self):
        b = self.board()
        self.assertEqual(sensor.seed(b), {"doubts": 2, "opened": 2, "rules": ["equation", "words-digits"]})
        self.assertEqual([t.status for t in b.targets], ["open", "open"])
        for t in b.targets:
            bound = [c for c in b.claims if t.id in c.target_refs]
            self.assertEqual({c.kind for c in bound}, {"observation", "contradiction"})
            self.assertTrue(all(c.verified and c.confidence == 1.0 for c in bound))
            for c in bound:
                if c.kind == "observation":
                    self.assertIn(c.evidence, " ".join(PAPERS[c.source_doc].split()))
        self.assertTrue(any("$374,400" in c.content for c in b.claims))

    def test_a_limit_keeps_the_board_from_flooding(self):
        os.environ["SWARM_DOUBT_LIMIT"] = "1"
        try:
            b = self.board()
            sensor.seed(b)
            self.assertEqual((len(b.targets), sum(c.kind == "contradiction" for c in b.claims)), (1, 2))
        finally:
            del os.environ["SWARM_DOUBT_LIMIT"]

    def test_the_older_blackboard_gets_verified_gaps_that_open_questions(self):
        b = swarm.Blackboard()
        sensor.seed(b, sensor.examine(self.paths))
        self.assertEqual([(e.type, e.verified, len(e.opens_questions)) for e in b.entries], [("gap", True, 1)] * 2)
        self.assertTrue(all("materiality:high" in e.tags for e in b.entries))

    def test_finished_work_is_checked_before_it_leaves(self):
        memo = Path(self.folder.name, "memo.md")
        memo.write_text("Escrow is 15% x $12,050,000 = $1,875,000.\n", encoding="utf-8")
        r = sensor.check(self.paths, [memo], self.folder.name)
        self.assertEqual([d["title"] for d in r["memo.md"]["slips"]], ["15% × $12,050,000 is $1,807,500, not $1,875,000"])
        self.assertEqual(len(r["memo.md"]["open"]), 2)
        self.assertEqual(json.loads(Path(self.folder.name, "doubt_report.json").read_text(encoding="utf-8")), r)

    def test_a_missing_tool_never_breaks_a_run(self):
        command, os.environ["SWARM_DOUBT_COMMAND"] = os.environ["SWARM_DOUBT_COMMAND"], "no-such-command"
        try:
            b = self.board()
            self.assertEqual((sensor.seed(b)["doubts"], b.targets, len(b.events)), (0, [], 1))
            self.assertIn("error", sensor.check(self.paths, self.paths[:1])["lease.md"])
        finally:
            os.environ["SWARM_DOUBT_COMMAND"] = command

    def test_off_unless_asked_for(self):
        self.assertFalse(sensor.enabled())


if __name__ == "__main__":
    unittest.main()
