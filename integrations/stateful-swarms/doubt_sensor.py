"""A doubt sensor for IRYS Stateful Swarms.

Before the first controller call it puts the contradictions that a calculator or a calendar can prove on the board,
as verified claims with their quotes, and opens a target for each so that the loop has to settle them.
After synthesis it checks the finished work against the source documents.

It makes no model calls. It needs Node 20 or later and the `doubt` command of Reasonable Doubt. If the tool is missing
or cannot read a file, that is logged and the run goes on.

    SWARM_ENABLE_DOUBT_SENSOR=1   turn it on (off by default, like the other sensors)
    SWARM_DOUBT_COMMAND           how to start the tool (default: doubt)
    SWARM_DOUBT_LIMIT             how many doubts may open a target or a question (default: 12)
"""
from __future__ import annotations

import json
import os
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

NAME = "reasonable-doubt"
FAILURES = (OSError, RuntimeError, ValueError, subprocess.SubprocessError)


def enabled() -> bool:
    return os.getenv("SWARM_ENABLE_DOUBT_SENSOR", "").strip().lower() in {"1", "true", "yes", "on"}


def examine(sources, draft=None, timeout: int = 120) -> dict:
    """Runs the tool on files and returns its report. The report can be checked again with `doubt verify`."""
    command = shlex.split(os.getenv("SWARM_DOUBT_COMMAND", "doubt"), posix=os.name != "nt")
    command[0] = shutil.which(command[0]) or command[0]
    args = [*command, *map(str, sources), "--format", "json", *(["--draft", str(draft)] if draft else [])]
    done = subprocess.run(args, capture_output=True, text=True, encoding="utf-8", timeout=timeout)
    if done.returncode not in (0, 1) or not done.stdout.strip():
        raise RuntimeError(f"{NAME}: {done.stderr.strip() or 'no report'}")
    return json.loads(done.stdout)


def seed(board, report: dict | None = None) -> dict:
    """Puts proven doubts on a loop Board or a swarm Blackboard. Returns what was added, for the log."""
    if report is None:
        try:
            with tempfile.TemporaryDirectory() as folder:
                report = examine(_files(board, Path(folder)))
        except FAILURES as e:
            _log(board, f"skipped: {e}", {})
            return {"doubts": 0, "opened": 0, "rules": [], "error": str(e)}
    doubts = [d for d in report.get("doubts", []) if d.get("grade") in ("proved", "if")]
    limit = int(os.getenv("SWARM_DOUBT_LIMIT", "12"))
    add = _on_loop if hasattr(board, "add_claim") else _on_swarm
    for i, d in enumerate(doubts):
        add(board, d, i < limit)
    summary = {"doubts": len(doubts), "opened": min(len(doubts), limit), "rules": sorted({d["rule"] for d in doubts})}
    _log(board, f"{summary['doubts']} contradictions proven in the sources", summary)
    return summary


def check(sources, deliverables, output_dir=None) -> dict:
    """Checks finished work against its sources: figures, dates and quotations. Writes doubt_report.json when given a folder."""
    out = {}
    for path in map(Path, deliverables):
        try:
            report = examine(sources, draft=path)
        except FAILURES as e:
            out[path.name] = {"slips": [], "open": [], "error": str(e)}
            continue
        out[path.name] = {"slips": (report.get("draft") or {}).get("doubts", []), "open": report.get("doubts", [])}
    if output_dir:
        Path(output_dir, "doubt_report.json").write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    return out


def _log(board, text: str, detail: dict) -> None:
    if hasattr(board, "log"):
        board.log("doubt_sensor", text, detail=detail)


def _say(d: dict) -> str:
    premise = f" This holds if {d['premise'][0].lower()}{d['premise'][1:]}" if d.get("premise") else ""
    return f"{d['title']}. Working: {d['shown']}.{premise}"


def _need(d: dict) -> str:
    where = ", ".join(dict.fromkeys(x["file"] for x in d["exhibits"]))
    return f"The papers contradict themselves ({where}): {d['title']}. {d.get('ask') or 'Which is right?'} Do not repeat either figure as settled; say which one is relied on and why."


def _on_loop(board, d: dict, opens: bool) -> None:
    kinds = sys.modules[type(board).__module__]
    targets = []
    if opens:
        target = kinds.Target(need=_need(d), materiality="high" if d["grade"] == "proved" else "medium", proposed_by=NAME)
        board.add_target(target)
        targets = [target.id]
    quotes = []
    for x in d["exhibits"]:
        c = kinds.Claim(kind="observation", content=f"{x['file']}, {x['at']}, says: {x['quote']}", source_doc=x["file"], source_section=x["at"],
                        evidence=x["quote"], target_refs=list(targets), confidence=1.0, verified=True, created_by=NAME)
        if board.add_claim(c):
            quotes.append(c.id)
    board.add_claim(kinds.Claim(kind="contradiction", content=_say(d), evidence=d["shown"], support_refs=quotes, target_refs=list(targets),
                                confidence=1.0, verified=True, created_by=NAME))


def _on_swarm(board, d: dict, opens: bool) -> None:
    entry = sys.modules[type(board).__module__].Entry
    kinds, first = sys.modules[entry.__module__], d["exhibits"][0]
    quotes = " | ".join(f"{x['file']}, {x['at']}: \"{x['quote']}\"" for x in d["exhibits"])
    board.add_entry(entry(
        type="gap", content=f"{_say(d)} Quotes: {quotes}", source=kinds.EntrySource(first["file"], first["at"], first["quote"]),
        created_by=kinds.WorkerRecord("doubt_sensor", d["rule"], getattr(board, "iteration", 0)), confidence=1.0, verified=True,
        tags=["debt_sensor", "debt_type:doubt", f"debt_subtype:{d['rule']}", "missing_work:compare", f"materiality:{'high' if d['grade'] == 'proved' else 'medium'}"],
        opens_questions=[_need(d)] if opens else []))


def _files(board, folder: Path) -> list[Path]:
    """The source files on disk. A source without one is written out as text, so that its passages can still be quoted."""
    files = []
    for s in getattr(board, "sources", None) or getattr(board, "documents", []):
        path = Path(str(getattr(s, "path", "") or getattr(s, "source_path", "") or ""))
        if not path.is_file():
            path = folder / (Path(s.name).name + ".md")
            path.write_text(s.text, encoding="utf-8")
        files.append(path)
    return files
