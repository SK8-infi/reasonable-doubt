"""How many figures of the answer key stand in the finished works? A plain search, no model.

    python figures.py

A figure is a number of 1,000 or more in the title or the text of a criterion. "$2.3 million" is 2,300,000, and
years are left out. The answer keys come from the public repository of Harvey LAB.
"""
import json
import re
import urllib.request
from pathlib import Path

LAB = "https://raw.githubusercontent.com/harveyai/harvey-labs/7be41d57fd5a6e97b5f246a029e810f83d09cd96/tasks/"
NUMBER = re.compile(r"(\d[\d,]*(?:\.\d+)?)(?:\s?(million|billion|thousand|[MBK])\b)?")
TIMES = {"thousand": 1e3, "K": 1e3, "million": 1e6, "M": 1e6, "billion": 1e9, "B": 1e9}


def figures(text):
    found = set()
    for number, unit in NUMBER.findall(text):
        value = float(number.replace(",", "")) * TIMES.get(unit, 1)
        year = "," not in number and not unit and 1900 <= value <= 2100
        if value >= 1000 and not year:
            found.add(round(value, 2))
    return found


if __name__ == "__main__":
    here = Path(__file__).parent
    tasks = {c["id"]: c["task"] for c in json.loads((here.parent / "evidence.json").read_text(encoding="utf-8"))}
    total = [0, 0, 0]
    for run in json.loads((here / "results.json").read_text(encoding="utf-8"))["runs"]:
        with urllib.request.urlopen(f"{LAB}{tasks[run['id']]}/task.json") as r:
            criteria = json.load(r)["criteria"]
        asked = set().union(*(figures(f"{c['title']} {c['match_criteria']}") for c in criteria))
        works = [figures((here / "works" / s / f"{run['id']}.md").read_text(encoding="utf-8")) for s in ("off", "on")]
        row = [len(asked), *(len(asked & w) for w in works)]
        total = [a + b for a, b in zip(total, row)]
        print(f"{run['id']:5} {row[0]:4} figures, in the work without the sensor {row[1]:3}, with it {row[2]:3}")
    print(f"all   {total[0]:4} figures, in the work without the sensor {total[1]:3}, with it {total[2]:3}")
