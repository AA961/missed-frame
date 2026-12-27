import type { RelInput } from "@/types/input";

export interface Token {
  input: RelInput;
  isDown: boolean;
  /** Frame in its own timeline, for display. */
  frame: number;
}

export type AlignedRow =
  | { type: "match"; actual: Token; expected: Token }
  | { type: "extra"; actual: Token }
  | { type: "missing"; expected: Token };

const isSame = (a: Token, b: Token): boolean =>
  a.input === b.input && a.isDown === b.isDown;

/**
 * Lines up what was pressed with what was expected using edit distance, so one missing
 * input does not turn everything after it into a mistake. Expected inputs after the
 * point where the player stopped are left out.
 */
export const alignSequences = (
  actual: readonly Token[],
  expected: readonly Token[],
): AlignedRow[] => {
  const rows = actual.length;
  const columns = expected.length;
  const cost: Uint16Array[] = Array.from(
    { length: rows + 1 },
    () => new Uint16Array(columns + 1),
  );
  for (let i = 0; i <= rows; i++) cost[i][0] = i;
  for (let j = 0; j <= columns; j++) cost[0][j] = j;
  for (let i = 1; i <= rows; i++) {
    for (let j = 1; j <= columns; j++) {
      const skip = Math.min(cost[i - 1][j], cost[i][j - 1]) + 1;
      cost[i][j] = isSame(actual[i - 1], expected[j - 1])
        ? Math.min(cost[i - 1][j - 1], skip)
        : skip;
    }
  }
  // Stopping early is free: end at the cheapest column of the last row.
  let j = 0;
  for (let column = 0; column <= columns; column++)
    if (cost[rows][column] < cost[rows][j]) j = column;
  let i = rows;
  const result: AlignedRow[] = [];
  while (i > 0 || j > 0) {
    const canMatch =
      i > 0 &&
      j > 0 &&
      isSame(actual[i - 1], expected[j - 1]) &&
      cost[i][j] === cost[i - 1][j - 1];
    if (canMatch)
      result.push({
        type: "match",
        actual: actual[--i],
        expected: expected[--j],
      });
    else if (i > 0 && cost[i][j] === cost[i - 1][j] + 1)
      result.push({ type: "extra", actual: actual[--i] });
    else result.push({ type: "missing", expected: expected[--j] });
  }
  return result.reverse();
};
