// An MCP server over standard input and output, so that an AI assistant can check documents, check its own draft, and
// have a doubt proved.
import readline from 'node:readline';
import { doubt, fromText, verify, markdown } from './index.js';
import { gather } from './cli.js';
import { VERSION } from './report/words.js';

const paths = { type: 'array', items: { type: 'string' }, description: 'Files or folders on this computer' };
const passage = {
  type: 'object',
  properties: {
    file: { type: 'string', description: 'File name' },
    quote: { type: 'string', description: 'Words copied letter for letter from the file' },
    figure: { type: 'string', description: 'The figure or date inside the quote, as printed' }
  },
  required: ['file', 'quote']
};
export const TOOLS = [
  {
    name: 'find_doubts',
    description:
      'Finds where documents contradict themselves: words against digits, totals that do not add up, impossible dates, ' +
      'broken references, missing exhibits, open blanks. Every result is proved from the page. Uses no AI and sends ' +
      'nothing anywhere.',
    inputSchema: { type: 'object', properties: { paths }, required: ['paths'] }
  },
  {
    name: 'check_draft',
    description:
      'Checks a memo or answer against its source documents before it is delivered: altered quotations, sums that are ' +
      'wrong, and doubtful points in the sources that the draft repeats as fact.',
    inputSchema: {
      type: 'object',
      properties: {
        paths,
        draft: { type: 'string', description: 'The text of the draft, or the path of a file that holds it' }
      },
      required: ['paths', 'draft']
    }
  },
  {
    name: 'prove',
    description:
      'Has a doubt of yours checked before you rely on it. Quotations are looked up letter for letter and arithmetic is ' +
      'done again with rounding allowed for. Kinds: "sum" (a stated figure against a formula of other figures), ' +
      '"conflict" (two passages that state one thing differently), "missing" (something appears nowhere in the files), ' +
      '"quote" (a passage is really there).',
    inputSchema: {
      type: 'object',
      properties: {
        paths,
        kind: { enum: ['sum', 'conflict', 'missing', 'quote'] },
        title: { type: 'string', description: 'The doubt in one sentence' },
        passages: {
          type: 'array',
          items: passage,
          description:
            'For a sum: the stated figure first, then the figures of the formula in order. For a conflict: the two ' +
            'passages.'
        },
        formula: {
          type: 'string',
          description:
            'For a sum: a formula over the other passages, called b, c, d and so on, such as "b + c - d" or ' +
            '"b * c / 12"'
        },
        terms: {
          type: 'array',
          items: { type: 'string' },
          description: 'For something missing: every wording it could have'
        }
      },
      required: ['paths', 'kind']
    }
  }
];

function proposal({ kind, title, passages = [], formula, terms }) {
  const exhibits = passages.map((p) => ({ file: p.file, quote: p.quote }));
  const figures = Object.fromEntries(
    passages.map((p, i) => ['abcdefghijklmnopqrstuvwxyz'[i], { exhibit: i, raw: p.figure }]).filter(([, f]) => f.raw)
  );
  if (kind === 'sum')
    return { rule: 'formula', title, exhibits, proof: { stated: 'a', formula: formula ?? '', figures } };
  if (kind === 'conflict')
    return passages.length === 2 && passages.every((p) => p.figure)
      ? { rule: 'same-quantity', title, exhibits, proof: { figures } }
      : { rule: 'both-said', title, exhibits };
  return kind === 'missing' ? { rule: 'absent', title, exhibits, proof: { terms } } : { rule: 'said', title, exhibits };
}

const HOW = {
  proved: 'proved',
  if: 'proved, if the figures are meant to belong together',
  argued: 'the passages are there; what they mean is a reading'
};

/** Runs one tool. What goes wrong is thrown, with a message for the assistant. */
export async function call(name, a) {
  const { files, skipped } = await gather(a.paths ?? []);
  const note = skipped.length ? `\n\nNot read: ${skipped.join('; ')}` : '';
  if (!files.length) throw new Error(`No readable files.${note}`);
  if (name === 'find_doubts') return markdown(await doubt(files)) + note;
  if (name === 'check_draft') {
    const own = /^[^\n]{1,400}\.\w{2,5}$/.test(a.draft) ? (await gather([a.draft]).catch(() => null))?.files[0] : null;
    const draft = own ?? fromText('Draft', a.draft ?? '');
    const papers = files.filter((f) => f.name !== own?.name);
    if (!draft.blocks.length) throw new Error('The draft is empty.');
    if (!papers.length) throw new Error('The draft is the only document. Name the papers that it is based on as well.');
    return markdown(await doubt(papers, { draft })) + note;
  }
  if (name === 'prove') {
    const v = verify(proposal(a), files);
    return v.ok ? `Holds (${HOW[v.grade]}): ${v.shown}` : `Does not hold: ${v.why}`;
  }
  throw new Error(`There is no tool called ${name}`);
}

const KNOWN = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
/** Answers one message. Notifications get no answer. */
export async function answer(m) {
  const ok = (result) => ({ jsonrpc: '2.0', id: m.id, result });
  const bad = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
  if (m.id === undefined) return null;
  switch (m.method) {
    case 'initialize':
      return ok({
        protocolVersion: KNOWN.includes(m.params?.protocolVersion) ? m.params.protocolVersion : KNOWN[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'reasonable-doubt', version: VERSION },
        instructions:
          'Before you deliver work based on documents, run check_draft on it. Tell the reader about every doubt that ' +
          'remains. Do not quietly correct one.'
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call':
      try {
        return ok({ content: [{ type: 'text', text: await call(m.params?.name, m.params?.arguments ?? {}) }] });
      } catch (e) {
        return ok({ isError: true, content: [{ type: 'text', text: e.message }] });
      }
    default: return bad(-32601, `Unknown method ${m.method}`);
  }
}
export async function serve({ input = process.stdin, output = process.stdout } = {}) {
  for await (const line of readline.createInterface({ input })) {
    if (!line.trim()) continue;
    let m;
    try {
      m = JSON.parse(line);
    } catch {
      output.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not JSON' } })}\n`);
      continue;
    }
    const a = await answer(m);
    if (a) output.write(`${JSON.stringify(a)}\n`);
  }
}
