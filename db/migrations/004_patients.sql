-- ───────────── Tool: Patients ─────────────
-- A doctor's own patients and their history. A record is one visit: either photos of a
-- prescription / report ("photo"), or a prescription written in the app ("prescription"),
-- which can be shared with the patient as a PDF.

CREATE TABLE patients (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          text NOT NULL,
  phone         text,
  sex           text CHECK (sex IN ('male', 'female', 'other')),
  -- Age as told at registration; the current age is worked out from age_noted_on.
  age_years     smallint CHECK (age_years BETWEEN 0 AND 130),
  age_noted_on  date,
  notes         text,          -- allergies, long-term conditions
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patients_user_idx       ON patients (user_id, created_at DESC);
CREATE INDEX patients_name_trgm_idx  ON patients USING gin (name gin_trgm_ops);

CREATE TABLE patient_records (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id    uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind          text NOT NULL CHECK (kind IN ('photo', 'prescription')),
  visit_date    date NOT NULL DEFAULT current_date,
  complaints    text,
  diagnosis     text,
  -- [{ name, dose, frequency, timing, duration, notes }]
  medicines     jsonb NOT NULL DEFAULT '[]',
  advice        text,
  follow_up     date,
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patient_records_patient_idx ON patient_records (patient_id, visit_date DESC, created_at DESC);
CREATE INDEX patient_records_user_idx    ON patient_records (user_id, created_at DESC);

CREATE TABLE patient_record_files (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  record_id      uuid NOT NULL REFERENCES patient_records(id) ON DELETE CASCADE,
  position       integer NOT NULL DEFAULT 0,
  storage_key    text NOT NULL,
  thumb_key      text,
  mime_type      text NOT NULL,
  original_name  text,
  size_bytes     bigint NOT NULL,
  width          integer,
  height         integer,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patient_record_files_record_idx ON patient_record_files (record_id, position);

-- What is printed at the top and bottom of written prescriptions.
CREATE TABLE prescription_pads (
  user_id          uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  doctor_name      text,
  qualifications   text,
  registration_no  text,
  clinic_name      text,
  address          text,
  phone            text,
  footer           text,      -- timings, "Not valid for medico-legal purposes"…
  updated_at       timestamptz NOT NULL DEFAULT now()
);
