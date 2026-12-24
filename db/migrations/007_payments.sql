-- Money actually received for an engagement. Sessions and salary say what was earned;
-- a payment says what was paid, when, and for which month's work (often an earlier one).
CREATE TABLE engagement_payments (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id  uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  amount         numeric(12,2) NOT NULL CHECK (amount > 0),
  received_on    date NOT NULL,
  for_month      date NOT NULL CHECK (extract(day FROM for_month) = 1), -- first day of the month
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX engagement_payments_engagement_month_idx ON engagement_payments (engagement_id, for_month);
