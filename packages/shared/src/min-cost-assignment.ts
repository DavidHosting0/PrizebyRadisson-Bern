/**
 * Cheapest one-to-one assignment of rows to columns (Hungarian method, O(rows² × columns)).
 * Needs at least as many columns as rows. Returns the column of every row.
 */
export function minCostAssignment(cost: ReadonlyArray<ReadonlyArray<number>>): number[] {
  const n = cost.length;
  if (n === 0) return [];
  const m = cost[0]!.length;
  if (m < n) throw new Error('minCostAssignment needs at least as many columns as rows');

  // 1-based potentials and matching; index 0 is the artificial start.
  const u = new Float64Array(n + 1);
  const v = new Float64Array(m + 1);
  const rowOfColumn = new Int32Array(m + 1);
  const previousColumn = new Int32Array(m + 1);

  for (let row = 1; row <= n; row++) {
    rowOfColumn[0] = row;
    let column = 0;
    const slack = new Float64Array(m + 1).fill(Infinity);
    const visited = new Uint8Array(m + 1);
    do {
      visited[column] = 1;
      const currentRow = rowOfColumn[column]!;
      const costs = cost[currentRow - 1]!;
      let delta = Infinity;
      let next = 0;
      for (let j = 1; j <= m; j++) {
        if (visited[j]) continue;
        const reduced = costs[j - 1]! - u[currentRow]! - v[j]!;
        if (reduced < slack[j]!) {
          slack[j] = reduced;
          previousColumn[j] = column;
        }
        if (slack[j]! < delta) {
          delta = slack[j]!;
          next = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (visited[j]) {
          u[rowOfColumn[j]!]! += delta;
          v[j]! -= delta;
        } else {
          slack[j]! -= delta;
        }
      }
      column = next;
    } while (rowOfColumn[column] !== 0);
    do {
      const from = previousColumn[column]!;
      rowOfColumn[column] = rowOfColumn[from]!;
      column = from;
    } while (column !== 0);
  }

  const result = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) {
    if (rowOfColumn[j]! > 0) result[rowOfColumn[j]! - 1] = j - 1;
  }
  return result;
}
