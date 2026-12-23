# With Irys's Blackboard MCP

[Blackboard MCP](https://github.com/dl1683/irys-stateful-swarms/tree/main/packages/blackboard-mcp) gives an AI agent a memory that outlives the session. It already has a place for a doubt: a signal of the type `contradiction_resolution`. While a critical signal is open, `bb_convergence` says that the work is not finished. What was missing is somebody who fills that place from the papers, with proof.

No code is needed. Two servers side by side and four sentences do it.

**1. Add both servers** to the `.mcp.json` of your project:

```json
{
  "mcpServers": {
    "blackboard": { "command": "npx", "args": ["-y", "@iqidis/blackboard-mcp"] },
    "reasonable-doubt": { "command": "npx", "args": ["-y", "github:SK8-infi/reasonable-doubt", "mcp"] }
  }
}
```

**2. Tell the agent**, for example in `CLAUDE.md` or `AGENTS.md`:

```
When you work on documents with the blackboard:
- After bb_create, call find_doubts with the folder of the documents. For every doubt it calls "Proved", call
  bb_add_signal with signal_type "contradiction_resolution", priority "critical", and the title, both quotes and
  their places as the content. Use priority "medium" for the others.
- Settle each of these signals with an entry that names it in addresses_signals. Say which figure you rely on and
  why, or that somebody has to be asked. Do not state either figure as settled before that.
- Before you give your answer, call check_draft with its text and the same folder, and correct what it finds.
- If you suspect a contradiction yourself, have it checked with prove before you record it.
```

Now a wrong total cannot pass through the memory as a fact with a source. The board does not converge until somebody has said what to do about it.

**What is tested and what is not.** The names and fields above were checked against the source of version 0.2.4 on 23 December 2026. That a list of proven doubts makes an AI speak up was [measured](../../research/NOTES.md) with IRYS's product and four other models, where the list was a Word file among the papers. This recipe with the blackboard has not been measured. If you try it, please tell us how it went.
