/** The numbers on the admin dashboard. Days are Dhaka days, and cancelled orders are never counted as sales. */
import { sql } from './db.mjs';

const TODAY = "(now() at time zone 'Asia/Dhaka')::date";
/** For each range: its first day, the width of one bar, and how far back the period before it lies. */
const RANGES = {
  7: { first: `${TODAY} - 6`, step: '1 day', back: '7 days' },
  30: { first: `${TODAY} - 29`, step: '1 day', back: '30 days' },
  90: { first: `${TODAY} - 90`, step: '7 days', back: '91 days' },
  365: { first: `(date_trunc('month', ${TODAY}) - interval '11 months')::date`, step: '1 month', back: '1 year' }
};

export async function dashboard(asked) {
  const range = Object.hasOwn(RANGES, asked) ? asked : '30';
  const { first, step, back } = RANGES[range];
  const start = `(((${first})::timestamp) at time zone 'Asia/Dhaka')`;
  const sold = `o.status <> 'cancelled' and o.created_at >= ${start}`;
  const [[now], periods, bars, statuses, categories, woods, best] = await Promise.all([
    sql(`select count(*) filter (where not seen)::int as "newOrders", count(*) filter (where status not in ('delivered','cancelled'))::int as open,
      coalesce(sum(total - case when paid then total when advance_paid then advance else 0 end) filter (where status <> 'cancelled'), 0)::float8 as due from orders`),
    // The period before is cut at the same hour, so today's half day is compared with a half day.
    sql(`select o.created_at >= ${start} as current, count(*)::int as orders, sum(o.total)::float8 as sales,
      sum(case when o.paid then o.total when o.advance_paid then o.advance else 0 end)::float8 as received
      from orders o where o.status <> 'cancelled' and (o.created_at >= ${start} or (o.created_at >= ${start} - interval '${back}' and o.created_at < now() - interval '${back}')) group by 1`),
    sql(`select to_char(day, 'YYYY-MM-DD') as "from", to_char(least(day + interval '${step}' - interval '1 day', ${TODAY}), 'YYYY-MM-DD') as "to", count(o.id)::int as orders, coalesce(sum(o.total), 0)::float8 as sales
      from generate_series((${first})::timestamp, ${TODAY}::timestamp, interval '${step}') as day
      left join orders o on o.status <> 'cancelled' and o.created_at at time zone 'Asia/Dhaka' >= day and o.created_at at time zone 'Asia/Dhaka' < day + interval '${step}' group by day order by day`),
    sql(`select o.status, count(*)::int as n from orders o where o.created_at >= ${start} group by 1`),
    sql(`select coalesce(c.label, 'Custom orders') as name, sum(i.price * i.qty)::float8 as sales, sum(i.qty)::int as qty from order_items i join orders o on o.id = i.order_id
      left join products p on p.id = i.product_id left join categories c on c.id = p.category where ${sold} group by 1 order by 2 desc, 1`),
    sql(`select i.wood, sum(i.price * i.qty)::float8 as sales, sum(i.qty)::int as qty from order_items i join orders o on o.id = i.order_id where ${sold} group by 1`),
    sql(`select i.name, max(i.image) as image, sum(i.qty)::int as qty, sum(i.price * i.qty)::float8 as sales from order_items i join orders o on o.id = i.order_id where ${sold} group by i.name order by 3 desc, 4 desc, 1 limit 5`)
  ]);
  const none = { orders: 0, sales: 0, received: 0 };
  const period = (current) => { const { current: _, ...sums } = periods.find((p) => p.current === current) || none; return sums; };
  return { range, now, period: period(true), before: period(false), bars, statuses: Object.fromEntries(statuses.map((s) => [s.status, s.n])), categories, woods, best };
}
