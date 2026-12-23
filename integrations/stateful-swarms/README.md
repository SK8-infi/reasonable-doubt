# A doubt sensor for IRYS Stateful Swarms

[Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) keeps everything its agents learn on a blackboard, as claims with a source. It has sensors that look for open questions, and plain code that checks whether a value *made it* into the finished work. This sensor adds the question before that: is the value *right*?

It does two things, and makes no model calls:

- **Before the first controller call** it reads the source papers and puts every contradiction it can prove on the board, as verified claims with their exact quotes. For each it opens a target: the papers contradict themselves, do not repeat either figure as settled, say which one is relied on and why. The loop then has to settle it like any other target.
- **After synthesis** it checks the finished work against the sources and writes `doubt_report.json`: changed quotations, sums and deadlines that are wrong, and doubtful points that the work repeats as fact.

## Turn it on

You need Node.js 20 or later.

```
cp doubt_sensor.py  <irys-stateful-swarms>/src/
cd <irys-stateful-swarms>
git apply <this folder>/stateful-swarms.patch

export SWARM_ENABLE_DOUBT_SENSOR=1
export SWARM_DOUBT_COMMAND="npx -y github:SK8-infi/reasonable-doubt"
```

It is off by default, like the other sensors. If the tool is missing or cannot read a file, that is logged and the run goes on.

| Variable | Meaning | Default |
|---|---|---|
| `SWARM_ENABLE_DOUBT_SENSOR` | turns it on | off |
| `SWARM_DOUBT_COMMAND` | how to start the tool | `doubt` |
| `SWARM_DOUBT_LIMIT` | how many doubts may open a target | 12 |

The patch adds five lines in two files, `src/loop/__init__.py` and `src/runner.py`. The sensor works with both blackboards of the project: `src/loop/state.py` (claims and targets) and `src/swarm/blackboard.py` (entries).

## Tests

```
python -m unittest discover -s integrations/stateful-swarms
```

They run against small stand-ins for the two blackboards. Set `STATEFUL_SWARMS` to a checkout of the project to run them against the real classes.
