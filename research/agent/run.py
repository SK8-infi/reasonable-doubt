"""IRYS's open source agent on the papers of a task: once as it is, once with the doubt sensor.

    python run.py <irys-stateful-swarms, with the sensor in place> <task folder> <folder for the results>

A task folder holds task.json and documents/*.md; tasks.mjs writes them. One model plays every role of the agent.
A question that both runs ask gets the same answer, so the runs differ from the moment when the sensor speaks,
and a run that broke off goes on where it stopped. service.py says which key, model and pace to set.
"""
import json
import os
import sys
import threading
from pathlib import Path

from service import ask

swarms, folder, out = map(Path, sys.argv[1:4])
sys.path.insert(0, str(swarms))
from src.swarm import run_swarm  # noqa: E402
from src.swarm.models import Document, ModelResult, Task  # noqa: E402


class Caller:
    def __init__(self):
        self.calls, self.lock = 0, threading.Lock()

    def complete(self, prompt, *, max_tokens=8192, temperature=0.05, json_mode=True):
        with self.lock:
            self.calls += 1
        return ModelResult(**ask(prompt, out / "answers", max_tokens, temperature))


given = json.loads((folder / "task.json").read_text(encoding="utf-8"))
papers = [
    Document(id=f"doc_{i}", name=p.name, text=p.read_text(encoding="utf-8"), size_bytes=p.stat().st_size,
             metadata={"extension": p.suffix, "path": str(p)})
    for i, p in enumerate(sorted((folder / "documents").iterdir()))
]
for sensor in ("off", "on"):
    os.environ["SWARM_ENABLE_DOUBT_SENSOR"] = "1" if sensor == "on" else ""
    place = out / sensor / given["id"]
    if (place / "memo.md").exists():
        continue
    place.mkdir(parents=True, exist_ok=True)
    task = Task(instruction=given["instructions"], documents=papers, output_dir=str(place),
                metadata={"title": "", "work_type": "", "deliverables": {"memo": "memo.docx"}})
    caller = Caller()
    work, _ = run_swarm(task, caller, synthesis_caller=caller, reviewer_caller=caller, max_iterations=3, min_iterations=1)
    if isinstance(work, dict):
        work = "\n\n".join(f"=== {name} ===\n{text}" for name, text in work.items())
    (place / "memo.md").write_text(work, encoding="utf-8")
    print(given["id"], "sensor", sensor, caller.calls, "calls", len(work), "characters", flush=True)
