export function parseReplyCount(expression: string): ((count: number) => boolean) | undefined {
  const match = expression.match(/^(<=|>=|<|>|=)?(\d+)$/);
  if (!match) return undefined;
  const count = +match[2];
  switch (match[1]) {
    case '<':  return value => value < count;
    case '<=': return value => value <= count;
    case '>':  return value => value > count;
    case '>=': return value => value >= count;
    default:   return value => value === count;
  }
}
