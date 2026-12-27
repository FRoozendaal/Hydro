import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../docs/logic.js';

const entry = (day, ml, name = 'Water', t = '10:00', id = 1) => ({ id, day, t, name, color: '#257de0', ml });

test('een nieuw doel verandert eerdere dagen niet', () => {
  let d = L.withGoal(L.emptyData(), '2026-12-01', 2000);
  d = L.withGoal(d, '2026-12-10', 2500);
  assert.equal(L.goalOn(d, '2026-12-09'), 2000);
  assert.equal(L.goalOn(d, '2026-12-10'), 2500);
  d = L.withGoal(d, '2026-12-10', 2600);
  assert.equal(d.goals.length, 2);
  assert.equal(L.goalOn(d, '2026-11-01'), 2000);
});
test('doel blijft binnen de grenzen', () => {
  assert.equal(L.withGoal(L.emptyData(), '2026-12-01', 100).goals[0].ml, 500);
  assert.equal(L.withGoal(L.emptyData(), '2026-12-01', 9000).goals[0].ml, 5000);
});
test('percentage rondt niet op naar 100', () => {
  assert.equal(L.percent(1999, 2000), 99);
  assert.equal(L.percent(2000, 2000), 100);
  assert.equal(L.percent(3000, 2000), 150);
});
test('dagen verschuiven over maand, jaar en zomertijd', () => {
  assert.equal(L.shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(L.shiftDay('2028-03-01', -1), '2028-02-29');
  assert.equal(L.shiftDay('2026-03-28', 1), '2026-03-29');
  assert.equal(L.shiftDay('2026-03-29', 1), '2026-03-30');
  assert.equal(L.shiftDay('2026-10-25', 1), '2026-10-26');
});
test('maand telt vanaf de eerste dag en vandaag alleen als het doel gehaald is', () => {
  let d = L.withGoal(L.emptyData(), '2026-12-10', 1000);
  d = { ...d, log: [entry('2026-12-10', 1000), entry('2026-12-12', 400), entry('2026-12-13', 500)] };
  assert.deepEqual(L.monthStats(L.monthDays(d, 2026, 11, '2026-12-13')), { n: 3, hit: 1, pct: 33, avg: 467 });
  d.log.push(entry('2026-12-13', 500));
  assert.deepEqual(L.monthStats(L.monthDays(d, 2026, 11, '2026-12-13')), { n: 4, hit: 2, pct: 50, avg: 600 });
  assert.equal(L.monthStats(L.monthDays(L.emptyData(), 2026, 11, '2026-12-13')).n, 0);
});
test('back-up komt ongewijzigd terug', () => {
  const d = { ...L.withGoal(L.emptyData(), '2026-12-10', 1800), log: [entry('2026-12-10', 300)], last: { name: 'Water', ml: 300 }, backupAt: '2026-12-10' };
  assert.deepEqual(L.parseData(JSON.stringify(d)), d);
});
test('ongeldige back-ups worden geweigerd', () => {
  const ok = L.emptyData();
  const bad = [null, {}, { ...ok, version: 2 }, { ...ok, drinks: [] }, { ...ok, sizes: ['250'] },
    { ...ok, drinks: [{ name: 'x', color: 'red" onload="x' }] }, { ...ok, log: [entry('2026-02-30', 100)] },
    { ...ok, log: [entry('2026-12-10', -5)] }, { ...ok, log: [entry('2026-12-10', 100, 'Water', '25:00')] }];
  for (const b of bad) assert.throws(() => L.parseData(JSON.stringify(b)));
  assert.throws(() => L.parseData('geen json'));
});
