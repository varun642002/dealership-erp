/**
 * SQL fragments for netting sales returns out of invoice figures.
 * Returns are recorded per (invoice, product); their value is qty x the line's average GST-inclusive rate
 * (invoice_items.total / qty). Pure strings, no DB access, so it is safe to import anywhere.
 */
export const RET_LINES = `(SELECT r.invoice_id, r.product_id, r.q AS ret_qty, CAST(ROUND(r.q * 1.0 * g.total / g.qty) AS INTEGER) AS ret_total
    FROM (SELECT invoice_id, product_id, SUM(qty) AS q FROM sales_returns GROUP BY invoice_id, product_id) r
    JOIN (SELECT invoice_id, product_id, SUM(qty) AS qty, SUM(total) AS total FROM invoice_items GROUP BY invoice_id, product_id) g
      ON g.invoice_id = r.invoice_id AND g.product_id = r.product_id)`;

/** GST-inclusive value returned against the invoice aliased `inv` (a correlated scalar subquery). */
export const retValue = (inv: string) =>
  `(SELECT COALESCE(SUM(rl.ret_total), 0) FROM ${RET_LINES} rl WHERE rl.invoice_id = ${inv}.id)`;

/** Units returned against the invoice aliased `inv`. */
export const retUnits = (inv: string) =>
  `(SELECT COALESCE(SUM(rq.qty), 0) FROM sales_returns rq WHERE rq.invoice_id = ${inv}.id)`;
