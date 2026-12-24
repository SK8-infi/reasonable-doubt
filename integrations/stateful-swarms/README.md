# A doubt sensor for IRYS Stateful Swarms

[Stateful Swarms](https://github.com/dl1683/irys-stateful-swarms) keeps everything its agents learn on a blackboard, as claims with a source. It has sensors that look for open questions, and plain code that checks whether a value *made it* into the finished work. This sensor adds the question before that: is the value *right*?

It does two things, and makes no model calls:

- **Before the first working round** it reads the source papers and puts every contradiction it can prove on the board, with its exact quotes. For each it opens a target or a question: the papers contradict themselves, do not repeat either figure as settled, say which one is relied on and why. The run then has to settle it like any other. Doubts that are only "worth a look" stay off the board.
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

It is off by default, like the other sensors. Whatever goes wrong with it is logged, and the run goes on.

| Variable | Meaning | Default |
|---|---|---|
| `SWARM_ENABLE_DOUBT_SENSOR` | turns it on | off |
| `SWARM_DOUBT_COMMAND` | how to start the tool | `doubt` |
| `SWARM_DOUBT_LIMIT` | how many doubts may open a target | 12 |

The patch adds eleven lines in three files and changes none: `src/swarm/__init__.py` and `src/loop/__init__.py`, the two ways of running, and `src/runner.py`, which writes the finished work. It was made from commit `df49048`.

## Does it help?

We ran the agent on six tasks of Harvey LAB, each once without and once with the sensor (Nemotron 3.5 Super 120B in every role, `max_iterations` 3, commit `df49048`). They are the shortest of the tasks where the published run had repeated an error in the papers.

| | Without the sensor | With it |
|---|---|---|
| The finished work tells the reader about the error | 2 of 6 | **5 of 6** |
| Figures from the answer key that stand in the work | 159 of 272 | 175 of 272 |
| Questions to the model | 689 | 712 |

All nine contradictions that the sensor put on the board were real. Six tasks are few, and neither the full benchmark nor its grading has been run. [How it was done, and all twelve finished works](../../research/NOTES.md#the-sensor-inside-iryss-own-agent).

## Tests

```
STATEFUL_SWARMS=<irys-stateful-swarms, with the sensor in place> python -m unittest discover -s integrations/stateful-swarms
```

They use the project's own boards, both ways of running and its runner, and call no model. GitHub runs them on every change, inside the project at the commit above.
