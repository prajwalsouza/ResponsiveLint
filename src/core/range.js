export function range(from, to, step) {
  if (!Number.isSafeInteger(step) || step <= 0) throw new Error('--step needs a whole number above 0.');
  if (![from, to].every((n) => Number.isSafeInteger(n) && n > 0) || from > to)
    throw new Error('--from and --to need positive whole widths in increasing order.');
  if (Math.ceil((to - from) / step) >= 1000000) throw new Error('Choose a larger --step to check at most one million widths.');
  const out = [];
  for (let w = from; w < to; w += step) out.push(w);
  out.push(to);
  return out;
}
