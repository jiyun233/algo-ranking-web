import assert from 'node:assert/strict';
import { test } from 'node:test';
import { placeContestStandings, placePointStandings } from '../src/utils/board-places.ts';

const mark = (row) => [row.place.number, row.place.medal?.key ?? null];

test('a twenty-person board uses the 2 / 6 / 12 cutoffs and fills ranks missing from the old points API', () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ counted: true, solved: 19 - i, rank: i < 10 ? i + 1 : null }));
  const placed = placePointStandings(rows);
  assert.deepEqual([0, 1, 2, 5, 6, 11, 12, 19].map(i => mark(placed[i])), [
    [1, 'gold'], [2, 'gold'], [3, 'silver'], [6, 'silver'], [7, 'bronze'], [12, 'bronze'], [13, null], [20, null],
  ]);
});

test('an unofficial entrant stays in the original second row without using the second-place medal', () => {
  const rows = [2891, 4055, 5815, 5881, 7485, 8139, 8173].map((externalRank, i) => ({
    counted: i !== 1, externalRank,
  }));
  // The deployed details endpoint supplies platform-wide ranks but no local rank field.
  const placed = placeContestStandings({ contest: { platform: 'atcoder' }, rows });
  assert.deepEqual(placed.map(r => r.externalRank), rows.map(r => r.externalRank));
  assert.deepEqual(placed.map(mark), [[1, 'gold'], [2, null], [2, 'silver'], [3, 'bronze'], [4, 'bronze'], [5, null], [6, null]]);
});

test('a tie across a medal boundary shares a medal and skips the next rank', () => {
  const rows = [12, 9, 7, 7, 6, 5, 4, 3, 2, 1].map(solved => ({ counted: true, solved, rank: null }));
  const placed = placePointStandings(rows);
  assert.deepEqual(placed.slice(1, 5).map(mark), [[2, 'silver'], [3, 'silver'], [3, 'silver'], [5, 'bronze']]);
  assert.deepEqual(placePointStandings(rows.slice(0, 2).map(r => ({ ...r, counted: false }))).map(mark), [[1, null], [2, null]]);
  assert.deepEqual(placePointStandings([]), []);
});

test('missing details ranks respect the contest tiebreak instead of using awarded points', () => {
  const rows = [100, 100, 90].map((totalScore, i) => ({ counted: true, totalScore, penalty: [10, 20, 10][i], solved: i, externalRank: null }));
  const board = (rankType) => placeContestStandings({ contest: { platform: 'nowcoder', scoreBased: true, rankType }, rows });
  assert.deepEqual(board('OI').map(r => r.place.number), [1, 1, 3]);
  assert.deepEqual(board('WEEKLY').map(r => r.place.number), [1, 2, 3]);
});
