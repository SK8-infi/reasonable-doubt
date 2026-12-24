"""Doubt sensor: contradictions in the source papers that arithmetic, a calendar or a search can prove.

It runs twice and makes no model calls:

1. `seed` runs before the first working round. It puts each proven contradiction on the board, with its exact
   quotes, and opens a target (src/loop) or a question (src/swarm) for it, so that the run has to say which
   figure it relies on.
2. `check` runs after the deliverables are written. It compares them with the sources and writes
   `doubt_report.json`: sums and deadlines that are wrong, quotations that were changed, and contradictions that
   the work repeats.

The contradictions come from Reasonable Doubt (https://github.com/SK8-infi/reasonable-doubt, MIT), a command line
tool without dependencies that needs Node.js 20 or later. If it is missing, too slow or cannot read a file, that
is logged and the run goes on.

    SWARM_ENABLE_DOUBT_SENSOR=1   turn it on (off by default, like the other sensors)
    SWARM_DOUBT_COMMAND           how to start the tool (default: doubt)
    SWARM_DOUBT_LIMIT             how many contradictions may open a target or a question (default: 12)
"""
from __future__ import annotations

import json
import os
import shlex
import shutil
import subprocess
from pathlib import Path

NAME = "reasonable-doubt"
TASK = "Do not repeat either figure as settled; say which one is relied on and why."


def enabled() -> bool:
    return os.getenv("SWARM_ENABLE_DOUBT_SENSOR", "").strip().lower() in {"1", "true", "yes", "on"}


def examine(sources, draft=None, timeout: int = 120) -> dict:
    """Runs the tool on files and returns its report. The report can be checked again with `doubt verify`."""
    command = shlex.split(os.getenv("SWARM_DOUBT_COMMAND", "doubt"), posix=os.name != "nt")
    command[0] = shutil.which(command[0]) or command[0]
    args = [*command, *map(str, sources), "--format", "json", *(["--draft", str(draft)] if draft else [])]
    done = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    if done.returncode not in (0, 1) or not done.stdout.strip():
        raise RuntimeError(f"{NAME}: {done.stderr.strip() or 'no report'}")
    return json.loads(done.stdout)


def seed(board, report: dict | None = None) -> dict:
    """Puts the proven contradictions on a loop Board or a swarm Blackboard. Returns what was added."""
    summary = {"doubts": 0, "opened": 0, "rules": []}
    try:
        files = _paths(getattr(board, "sources", None) or getattr(board, "documents", []))
        if report is None and not files:
            return summary
        found = (report or examine(files)).get("doubts", [])
        # what is only argued, or only "worth a look", stays off the board
        strong = [d for d in found if d.get("grade") in ("proved", "if") and not d.get("loose")]
        limit = int(os.getenv("SWARM_DOUBT_LIMIT", "12"))
        add = _on_loop if hasattr(board, "add_claim") else _on_swarm
        quotes: dict[tuple, str] = {}
        for i, d in enumerate(strong):
            add(board, d, i < limit, quotes)
        summary = {
            "doubts": len(strong), "opened": min(len(strong), limit), "rules": sorted({d["rule"] for d in strong}),
        }
        _log(board, f"{summary['doubts']} contradictions proven in the sources", summary)
    except Exception as exc:  # an optional sensor never ends a run
        summary["error"] = str(exc)
        _log(board, f"skipped: {exc}", summary)
    return summary


def check(documents, deliverables, output_dir=None) -> dict:
    """Checks finished work against its sources, and writes doubt_report.json when it is given a folder."""
    out = {}
    for path in map(Path, deliverables):
        try:
            report = examine(_paths(documents), draft=path)
            slips = (report.get("draft") or {}).get("doubts", [])
            out[path.name] = {"slips": slips, "open": report.get("doubts", [])}
        except Exception as exc:
            out[path.name] = {"slips": [], "open": [], "error": str(exc)}
    if output_dir:
        report_path = Path(output_dir, "doubt_report.json")
        report_path.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    return out


def _paths(items) -> list[Path]:
    """The files of sources, documents or plain paths. What has no file on disk is left out."""
    paths = []
    for x in items:
        place = getattr(x, "path", "") or getattr(x, "source_path", "") or getattr(x, "metadata", {}).get("path", "")
        path = x if isinstance(x, Path) else Path(str(place)) if place else None
        if path and path.is_file():
            paths.append(path)
    return paths


def _log(board, text: str, detail: dict) -> None:
    if hasattr(board, "log"):
        board.log("doubt_sensor", text, detail=detail)


def _say(d: dict) -> str:
    premise = f" This holds if {d['premise'][0].lower()}{d['premise'][1:]}" if d.get("premise") else ""
    return f"{d['title']}. Working: {d['shown']}.{premise}"


def _where(d: dict) -> str:
    return ", ".join(dict.fromkeys(x["file"] for x in d["exhibits"]))


def _in_doubt(d: dict) -> list[int]:
    """The exhibits that a doubt speaks against: the one with the stated figure, or both sides if none is stated."""
    proof = d.get("proof") or {}
    stated = (proof.get("figures") or {}).get(proof.get("stated") or "")
    return [stated["exhibit"]] if stated else list(range(len(d["exhibits"])))


def _on_loop(board, d: dict, opens: bool, quotes: dict[tuple, str]) -> None:
    from .loop.state import Claim, Target

    targets = []
    if opens:
        materiality = "high" if d["grade"] == "proved" else "medium"
        ask = d.get("ask") or "Which is right?"
        need = f"The papers contradict themselves ({_where(d)}): {d['title']}. {ask} {TASK}"
        target = Target(need=need, materiality=materiality, proposed_by=NAME)
        board.add_target(target)
        targets = [target.id]
    common = {"confidence": 1.0, "verified": True, "created_by": NAME}
    refs = []
    for x in d["exhibits"]:
        key = (x["file"], x["at"], x["quote"])
        if key in quotes:  # two contradictions about one passage share its claim
            board.bind_claim(quotes[key], targets)
        else:
            c = Claim(
                kind="observation", content=f"{x['quote']} ({x['file']}, {x['at']})", source_doc=x["file"],
                source_section=x["at"], evidence=x["quote"], target_refs=list(targets), **common,
            )
            if board.add_claim(c):
                quotes[key] = c.id
        refs.append(quotes.get(key))
    board.add_claim(Claim(
        kind="contradiction", content=_say(d), evidence=d["shown"], support_refs=[r for r in refs if r],
        contradicts_refs=[refs[i] for i in _in_doubt(d) if refs[i]], target_refs=list(targets), **common,
    ))


def _on_swarm(board, d: dict, opens: bool, quotes: dict[tuple, str]) -> None:
    from .swarm.models import Entry, EntrySource, WorkerRecord, gen_entry_id

    first = d["exhibits"][0]
    said = " | ".join(f"{x['file']}, {x['at']}: \"{x['quote']}\"" for x in d["exhibits"])
    # A gap reaches the synthesis as an open issue. `contradicts_entries` would mark the passages as disputed, and
    # disputed entries are left out of the synthesis.
    board.add_entry(Entry(
        id=gen_entry_id(), type="gap", content=f"{_say(d)} {TASK} Quotes: {said}",
        source=EntrySource(first["file"], first["at"], first["quote"]),
        created_by=WorkerRecord("doubt_sensor", d["rule"], board.iteration), confidence=1.0, verified=True,
        tags=[
            "debt_sensor", "debt_type:doubt", f"debt_subtype:{d['rule']}", "missing_work:compare",
            f"materiality:{'high' if d['grade'] == 'proved' else 'medium'}",
        ],
        # short, because the board takes questions with much the same words for one
        opens_questions=[f"{d['title']} ({_where(d)}). Which is right?"] if opens else [],
    ))
