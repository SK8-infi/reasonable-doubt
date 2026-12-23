// Lines two texts up word by word.
export const words = (s) =>
  [...s.matchAll(/(?:\[\p{L}\](?=\p{L}))?[\p{L}\p{N}]+(?:[.,'’%-][\p{L}\p{N}]+)*%?/gu)].map((m) => ({
    w: m[0].toLowerCase().replace(/’/g, "'").replace(/[[\]]/g, ''),
    a: m.index,
    z: m.index + m[0].length
  }));

/**
 * Lines two word lists up and returns the words that differ. `from` and `to` are the matching stretch of the source.
 */
export function align(q, s) {
  const n = q.length;
  const m = s.length;
  const D = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = 1; i <= n; i++) {
    D[i][0] = i;
    for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + (q[i - 1].w !== s[j - 1].w), D[i - 1][j] + 1, D[i][j - 1] + 1);
  }
  let j = D[n].indexOf(Math.min(...D[n]));
  let i = n;
  const to = j;
  const cost = D[n][j];
  const changes = [];
  while (i > 0) {
    const hit = j > 0 && q[i - 1].w === s[j - 1].w;
    if (hit && D[i][j] === D[i - 1][j - 1]) {
      i--;
      j--;
    } else if (j > 0 && D[i][j] === D[i][j - 1] + 1) {
      changes.unshift({ s: j - 1 });
      j--;
    } else if (j > 0 && D[i][j] === D[i - 1][j - 1] + 1) {
      changes.unshift({ q: i - 1, s: j - 1 });
      i--;
      j--;
    } else {
      changes.unshift({ q: i - 1 });
      i--;
    }
  }
  return { cost, from: j, to, changes };
}
