-- ───────────── Tool: Earnings ─────────────
-- An engagement is an arrangement a doctor works under (a chamber, an hourly duty,
-- a salaried job, OT). Its weekly slots are the plan; the calendar is generated from
-- them. engagement_sessions only stores days that differ from the plan or have
-- actuals (patients seen, hours worked, cancelled), plus one-off shifts.

CREATE TABLE engagements (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind               text NOT NULL CHECK (kind IN ('chamber', 'hourly', 'salary', 'ot')),
  name               text NOT NULL,          -- chamber / organisation name
  location           text,
  color              text NOT NULL DEFAULT '#ffc20e',
  currency           text NOT NULL DEFAULT 'INR',
  start_date         date NOT NULL DEFAULT current_date,
  end_date           date,                   -- open-ended when NULL
  is_recurring       boolean NOT NULL DEFAULT true, -- weekly slots vs. one-off shifts

  -- Chamber: the doctor earns fee_per_patient minus the chamber's commission.
  fee_per_patient    numeric(12,2),
  commission_type    text CHECK (commission_type IN ('percent', 'fixed')),
  commission_value   numeric(12,2),
  expected_patients  integer CHECK (expected_patients BETWEEN 0 AND 1000), -- per session, for projections

  -- Hourly duty, and OT paid by the hour.
  hourly_rate        numeric(12,2),

  -- OT: paid by the hour or a fixed fee each time; optionally under another engagement.
  ot_pay_mode        text CHECK (ot_pay_mode IN ('hourly', 'fixed')),
  fixed_fee          numeric(12,2),
  parent_id          uuid REFERENCES engagements(id) ON DELETE SET NULL,

  -- Monthly salary.
  monthly_salary     numeric(12,2),

  notes              text,
  archived           boolean NOT NULL DEFAULT false,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CHECK (end_date IS NULL OR start_date <= end_date),
  CHECK (parent_id IS NULL OR parent_id <> id),
  CHECK (kind <> 'chamber' OR fee_per_patient IS NOT NULL),
  CHECK (kind <> 'hourly'  OR hourly_rate IS NOT NULL),
  CHECK (kind <> 'salary'  OR monthly_salary IS NOT NULL),
  CHECK (kind <> 'ot' OR (ot_pay_mode = 'hourly' AND hourly_rate IS NOT NULL)
                       OR (ot_pay_mode = 'fixed'  AND fixed_fee IS NOT NULL))
);
CREATE INDEX engagements_user_idx ON engagements (user_id, archived, created_at);

-- Weekly plan: one row per weekday + time. end_time <= start_time means the slot
-- runs past midnight (e.g. a night duty 20:00–08:00).
CREATE TABLE engagement_slots (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id  uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  weekday        smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7), -- ISO: 1 = Monday
  start_time     time NOT NULL,
  end_time       time NOT NULL,
  CHECK (start_time <> end_time)
);
CREATE INDEX engagement_slots_engagement_idx ON engagement_slots (engagement_id, weekday);

-- Actuals and changes for one day. slot_id links it to the planned slot it
-- overrides; NULL means a one-off shift that is not part of the weekly plan.
CREATE TABLE engagement_sessions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id  uuid NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  slot_id        uuid REFERENCES engagement_slots(id) ON DELETE SET NULL,
  date           date NOT NULL,
  start_time     time NOT NULL,
  end_time       time NOT NULL,
  status         text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'done', 'cancelled')),
  patient_count  integer CHECK (patient_count BETWEEN 0 AND 1000),
  hours          numeric(5,2) CHECK (hours > 0 AND hours <= 24),  -- actual hours, when not the slot length
  amount         numeric(12,2),  -- earned amount, frozen when marked done
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CHECK (start_time <> end_time)
);
CREATE UNIQUE INDEX engagement_sessions_slot_day_key
  ON engagement_sessions (engagement_id, date, slot_id) WHERE slot_id IS NOT NULL;
CREATE INDEX engagement_sessions_engagement_date_idx ON engagement_sessions (engagement_id, date);
