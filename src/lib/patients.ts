import "server-only";
import { sql, sqlOne, transaction } from "./db";
import { isUuid } from "./documents";
import type { StoredFile } from "./uploads";
import type { Medicine, RecordKind, Sex } from "./patients-core";

/* ───────────────────────── Types ───────────────────────── */

export type Patient = {
  id: string;
  name: string;
  phone: string | null;
  sex: Sex | null;
  age_years: number | null;
  age_noted_on: string | null;
  notes: string | null;
  created_at: Date;
};

export type PatientListItem = Patient & { record_count: number; last_visit: string | null };

export type RecordFile = {
  id: string;
  position: number;
  mime_type: string;
  original_name: string | null;
  size_bytes: number;
  width: number | null;
  height: number | null;
  has_thumb: boolean;
};

export type PatientRecord = {
  id: string;
  patient_id: string;
  kind: RecordKind;
  visit_date: string;
  complaints: string | null;
  diagnosis: string | null;
  medicines: Medicine[];
  advice: string | null;
  follow_up: string | null;
  notes: string | null;
  created_at: Date;
};

export type RecordListItem = PatientRecord & {
  file_count: number;
  cover_file_id: string | null;
  cover_mime: string | null;
};

export type RecordDetail = PatientRecord & { files: RecordFile[]; patient: Patient };

export type Pad = {
  doctor_name: string | null;
  qualifications: string | null;
  registration_no: string | null;
  clinic_name: string | null;
  address: string | null;
  phone: string | null;
  footer: string | null;
};

const PATIENT_COLUMNS = "p.id, p.name, p.phone, p.sex, p.age_years, p.age_noted_on, p.notes, p.created_at";
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => "\\" + m);

/* ───────────────────────── Patients ───────────────────────── */

/** Most recently seen first. Each word must match the name or the phone number. */
export async function listPatients(userId: string, q = "", limit = 30) {
  const params: unknown[] = [userId];
  const where = ["p.user_id = $1"];
  for (const word of q.trim().split(/\s+/).filter(Boolean).slice(0, 6)) {
    params.push(`%${escapeLike(word)}%`);
    const digits = word.replace(/\D/g, "");
    if (digits.length >= 3) {
      params.push(`%${digits}%`);
      where.push(`(p.name ILIKE $${params.length - 1} OR regexp_replace(coalesce(p.phone, ''), '\\D', '', 'g') LIKE $${params.length})`);
    } else {
      where.push(`p.name ILIKE $${params.length}`);
    }
  }
  const rows = await sql<PatientListItem & { total: number }>(
    `SELECT ${PATIENT_COLUMNS},
            count(r.id)::int AS record_count,
            max(r.visit_date) AS last_visit,
            count(*) OVER()::int AS total
       FROM patients p LEFT JOIN patient_records r ON r.patient_id = p.id
      WHERE ${where.join(" AND ")}
      GROUP BY p.id
      ORDER BY greatest(max(r.created_at), p.created_at) DESC
      LIMIT ${Math.min(Math.max(limit, 1), 200)}`,
    params,
  );
  return { items: rows, total: rows[0]?.total ?? 0 };
}

export async function getPatient(userId: string, id: string) {
  if (!isUuid(id)) return null;
  return sqlOne<Patient>(`SELECT ${PATIENT_COLUMNS} FROM patients p WHERE p.id = $1 AND p.user_id = $2`, [id, userId]);
}

export type PatientInput = {
  name: string;
  phone: string | null;
  sex: Sex | null;
  age_years: number | null;
  notes: string | null;
};

export function parsePatientInput(body: unknown): { ok: true; data: PatientInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const str = (k: string, max: number) => {
    const v = typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "";
    return v || null;
  };
  const name = str("name", 120)?.replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Please enter the patient’s name" };
  const phone = str("phone", 30);
  if (phone && !/^[\d\s+()-]{5,}$/.test(phone)) return { ok: false, error: "That phone number doesn’t look right" };
  const ageRaw = b.age_years;
  let age_years: number | null = null;
  if (ageRaw !== null && ageRaw !== undefined && ageRaw !== "") {
    const n = Number(ageRaw);
    if (!Number.isInteger(n) || n < 0 || n > 130) return { ok: false, error: "Age should be a whole number of years" };
    age_years = n;
  }
  const sex = ["male", "female", "other"].includes(b.sex as string) ? (b.sex as Sex) : null;
  return { ok: true, data: { name, phone, sex, age_years, notes: str("notes", 2000) } };
}

export async function createPatient(userId: string, p: PatientInput) {
  return (await sqlOne<Patient>(
    `INSERT INTO patients (user_id, name, phone, sex, age_years, age_noted_on, notes)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $5::smallint IS NULL THEN NULL ELSE current_date END, $6)
     RETURNING id, name, phone, sex, age_years, age_noted_on, notes, created_at`,
    [userId, p.name, p.phone, p.sex, p.age_years, p.notes],
  ))!;
}

/** The age sent is the age today, so it is re-noted as of today. */
export async function updatePatient(userId: string, id: string, p: PatientInput) {
  if (!isUuid(id)) return false;
  const rows = await sql(
    `UPDATE patients
        SET name = $3, phone = $4, sex = $5, age_years = $6,
            age_noted_on = CASE WHEN $6::smallint IS NULL THEN NULL ELSE current_date END,
            notes = $7, updated_at = now()
      WHERE id = $1 AND user_id = $2 RETURNING id`,
    [id, userId, p.name, p.phone, p.sex, p.age_years, p.notes],
  );
  return rows.length > 0;
}

/** Deletes the patient and all their records. Returns storage keys to delete, or null if not found. */
export async function deletePatient(userId: string, id: string): Promise<string[] | null> {
  if (!isUuid(id)) return null;
  return transaction(async (client) => {
    const { rows: files } = await client.query<{ storage_key: string; thumb_key: string | null }>(
      `SELECT f.storage_key, f.thumb_key FROM patient_record_files f
         JOIN patient_records r ON r.id = f.record_id
        WHERE r.patient_id = $1 AND r.user_id = $2`,
      [id, userId],
    );
    const res = await client.query("DELETE FROM patients WHERE id = $1 AND user_id = $2", [id, userId]);
    if (!res.rowCount) return null;
    return files.flatMap((f) => [f.storage_key, f.thumb_key ?? ""]).filter(Boolean);
  });
}

export async function patientStats(userId: string) {
  const row = await sqlOne<{ patients: number; today: number; week: number }>(
    `SELECT (SELECT count(*)::int FROM patients WHERE user_id = $1) AS patients,
            count(*) FILTER (WHERE created_at >= current_date)::int AS today,
            count(*) FILTER (WHERE created_at >= current_date - 6)::int AS week
       FROM patient_records WHERE user_id = $1`,
    [userId],
  );
  return row ?? { patients: 0, today: 0, week: 0 };
}

/* ───────────────────────── Records ───────────────────────── */

const RECORD_COLUMNS = `r.id, r.patient_id, r.kind, r.visit_date, r.complaints, r.diagnosis, r.medicines,
  r.advice, r.follow_up, r.notes, r.created_at`;

export async function listRecords(userId: string, patientId: string) {
  if (!isUuid(patientId)) return [];
  return sql<RecordListItem>(
    `SELECT ${RECORD_COLUMNS},
            (SELECT count(*)::int FROM patient_record_files f WHERE f.record_id = r.id) AS file_count,
            cover.id AS cover_file_id, cover.mime_type AS cover_mime
       FROM patient_records r
       LEFT JOIN LATERAL (
         SELECT f.id, f.mime_type FROM patient_record_files f
          WHERE f.record_id = r.id ORDER BY f.position, f.created_at LIMIT 1
       ) cover ON true
      WHERE r.patient_id = $1 AND r.user_id = $2
      ORDER BY r.visit_date DESC, r.created_at DESC`,
    [patientId, userId],
  );
}

export async function getRecord(userId: string, id: string): Promise<RecordDetail | null> {
  if (!isUuid(id)) return null;
  const record = await sqlOne<PatientRecord>(
    `SELECT ${RECORD_COLUMNS} FROM patient_records r WHERE r.id = $1 AND r.user_id = $2`,
    [id, userId],
  );
  if (!record) return null;
  const [files, patient] = await Promise.all([
    sql<RecordFile>(
      `SELECT id, position, mime_type, original_name, size_bytes::int, width, height,
              (thumb_key IS NOT NULL) AS has_thumb
         FROM patient_record_files WHERE record_id = $1 ORDER BY position, created_at`,
      [id],
    ),
    getPatient(userId, record.patient_id),
  ]);
  return { ...record, files, patient: patient! };
}

/** The patient's most recent written prescription, to repeat it. */
export async function lastPrescription(userId: string, patientId: string) {
  if (!isUuid(patientId)) return null;
  return sqlOne<Pick<PatientRecord, "visit_date" | "complaints" | "diagnosis" | "medicines" | "advice">>(
    `SELECT visit_date, complaints, diagnosis, medicines, advice FROM patient_records
      WHERE patient_id = $1 AND user_id = $2 AND kind = 'prescription'
      ORDER BY visit_date DESC, created_at DESC LIMIT 1`,
    [patientId, userId],
  );
}

/** Medicines this doctor has prescribed before, most used first, for autocomplete. */
export async function medicineSuggestions(userId: string) {
  const rows = await sql<{ name: string }>(
    `SELECT min(m->>'name') AS name
       FROM (SELECT medicines FROM patient_records
              WHERE user_id = $1 AND kind = 'prescription'
              ORDER BY created_at DESC LIMIT 1000) r,
            jsonb_array_elements(r.medicines) m
      WHERE btrim(m->>'name') <> ''
      GROUP BY lower(btrim(m->>'name'))
      ORDER BY count(*) DESC
      LIMIT 300`,
    [userId],
  );
  return rows.map((r) => r.name);
}

export type RecordInput = {
  kind: RecordKind;
  visit_date: string | null;
  complaints: string | null;
  diagnosis: string | null;
  medicines: Medicine[];
  advice: string | null;
  follow_up: string | null;
  notes: string | null;
};

export function parseRecordInput(body: unknown): { ok: true; data: RecordInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const str = (v: unknown, max: number) => {
    const s = typeof v === "string" ? v.trim().slice(0, max) : "";
    return s || null;
  };
  const date = (v: unknown) => {
    const s = str(v, 10);
    return s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : null;
  };
  const kind: RecordKind = b.kind === "prescription" ? "prescription" : "photo";

  const medicines: Medicine[] = [];
  for (const m of Array.isArray(b.medicines) ? b.medicines.slice(0, 40) : []) {
    const o = (m ?? {}) as Record<string, unknown>;
    const med: Medicine = {
      name: str(o.name, 120) ?? "",
      dose: str(o.dose, 60) ?? "",
      frequency: str(o.frequency, 40) ?? "",
      timing: str(o.timing, 40) ?? "",
      duration: str(o.duration, 40) ?? "",
      notes: str(o.notes, 200) ?? "",
    };
    const filled = Object.values(med).some(Boolean);
    if (!filled) continue;
    if (!med.name) return { ok: false, error: "Each medicine needs a name" };
    medicines.push(med);
  }

  const data: RecordInput = {
    kind,
    visit_date: date(b.visit_date),
    complaints: str(b.complaints, 2000),
    diagnosis: str(b.diagnosis, 1000),
    medicines: kind === "prescription" ? medicines : [],
    advice: str(b.advice, 3000),
    follow_up: date(b.follow_up),
    notes: str(b.notes, 3000),
  };
  if (kind === "prescription" && !data.medicines.length && !data.advice && !data.diagnosis && !data.complaints) {
    return { ok: false, error: "Add at least one medicine or some advice" };
  }
  return { ok: true, data };
}

export async function createRecord(userId: string, patientId: string, r: RecordInput) {
  if (!isUuid(patientId)) return null;
  const row = await sqlOne<{ id: string }>(
    `INSERT INTO patient_records
       (user_id, patient_id, kind, visit_date, complaints, diagnosis, medicines, advice, follow_up, notes)
     SELECT $1, p.id, $3, coalesce($4::date, current_date), $5, $6, $7::jsonb, $8, $9, $10
       FROM patients p WHERE p.id = $2 AND p.user_id = $1
     RETURNING id`,
    [userId, patientId, r.kind, r.visit_date, r.complaints, r.diagnosis, JSON.stringify(r.medicines),
      r.advice, r.follow_up, r.notes],
  );
  return row?.id ?? null;
}

/** Updates a record (its kind never changes) and removes the given files. Returns storage keys to delete. */
export async function updateRecord(userId: string, id: string, r: RecordInput, removeFileIds: string[] = []) {
  if (!isUuid(id)) return null;
  return transaction(async (client) => {
    const res = await client.query(
      `UPDATE patient_records
          SET visit_date = coalesce($3::date, visit_date), complaints = $4, diagnosis = $5,
              medicines = CASE WHEN kind = 'prescription' THEN $6::jsonb ELSE medicines END,
              advice = $7, follow_up = $8, notes = $9, updated_at = now()
        WHERE id = $1 AND user_id = $2`,
      [id, userId, r.visit_date, r.complaints, r.diagnosis, JSON.stringify(r.medicines), r.advice, r.follow_up, r.notes],
    );
    if (!res.rowCount) return null;
    const ids = removeFileIds.filter(isUuid);
    if (!ids.length) return [] as string[];
    const { rows } = await client.query<{ storage_key: string; thumb_key: string | null }>(
      "DELETE FROM patient_record_files WHERE record_id = $1 AND id = ANY($2::uuid[]) RETURNING storage_key, thumb_key",
      [id, ids],
    );
    return rows.flatMap((f) => [f.storage_key, f.thumb_key ?? ""]).filter(Boolean);
  });
}

export async function deleteRecord(userId: string, id: string): Promise<{ patientId: string; keys: string[] } | null> {
  if (!isUuid(id)) return null;
  return transaction(async (client) => {
    const { rows: files } = await client.query<{ storage_key: string; thumb_key: string | null }>(
      `SELECT f.storage_key, f.thumb_key FROM patient_record_files f
         JOIN patient_records r ON r.id = f.record_id WHERE r.id = $1 AND r.user_id = $2`,
      [id, userId],
    );
    const { rows } = await client.query<{ patient_id: string }>(
      "DELETE FROM patient_records WHERE id = $1 AND user_id = $2 RETURNING patient_id",
      [id, userId],
    );
    if (!rows.length) return null;
    return { patientId: rows[0].patient_id, keys: files.flatMap((f) => [f.storage_key, f.thumb_key ?? ""]).filter(Boolean) };
  });
}

export async function ownsRecord(userId: string, id: string) {
  if (!isUuid(id)) return false;
  return !!(await sqlOne("SELECT 1 FROM patient_records WHERE id = $1 AND user_id = $2", [id, userId]));
}

export async function addRecordFile(recordId: string, f: StoredFile) {
  const row = await sqlOne<{ id: string }>(
    `INSERT INTO patient_record_files
       (record_id, position, storage_key, thumb_key, mime_type, original_name, size_bytes, width, height)
     VALUES ($1, (SELECT coalesce(max(position) + 1, 0) FROM patient_record_files WHERE record_id = $1),
             $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [recordId, f.storage_key, f.thumb_key, f.mime_type, f.original_name, f.size_bytes, f.width, f.height],
  );
  return row!.id;
}

export async function reorderRecordFiles(userId: string, recordId: string, fileIds: string[]) {
  await sql(
    `UPDATE patient_record_files f SET position = o.ord - 1
       FROM unnest($3::uuid[]) WITH ORDINALITY AS o(id, ord), patient_records r
      WHERE f.id = o.id AND f.record_id = $2 AND r.id = f.record_id AND r.user_id = $1`,
    [userId, recordId, fileIds.filter(isUuid)],
  );
}

export async function getRecordFileForUser(userId: string, fileId: string) {
  if (!isUuid(fileId)) return null;
  return sqlOne<{ storage_key: string; thumb_key: string | null; mime_type: string; original_name: string | null }>(
    `SELECT f.storage_key, f.thumb_key, f.mime_type, f.original_name
       FROM patient_record_files f JOIN patient_records r ON r.id = f.record_id
      WHERE f.id = $1 AND r.user_id = $2`,
    [fileId, userId],
  );
}

/* ───────────────────────── Prescription pad ───────────────────────── */

const PAD_FIELDS = ["doctor_name", "qualifications", "registration_no", "clinic_name", "address", "phone", "footer"] as const;

export async function getPad(userId: string): Promise<Pad | null> {
  return sqlOne<Pad>(`SELECT ${PAD_FIELDS.join(", ")} FROM prescription_pads WHERE user_id = $1`, [userId]);
}

export function parsePadInput(body: unknown): Pad {
  const b = (body ?? {}) as Record<string, unknown>;
  const str = (k: string, max: number) => {
    const v = typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "";
    return v || null;
  };
  return {
    doctor_name: str("doctor_name", 120),
    qualifications: str("qualifications", 200),
    registration_no: str("registration_no", 80),
    clinic_name: str("clinic_name", 120),
    address: str("address", 300),
    phone: str("phone", 80),
    footer: str("footer", 300),
  };
}

export async function savePad(userId: string, pad: Pad) {
  await sql(
    `INSERT INTO prescription_pads (user_id, ${PAD_FIELDS.join(", ")})
     VALUES ($1, ${PAD_FIELDS.map((_, i) => `$${i + 2}`).join(", ")})
     ON CONFLICT (user_id) DO UPDATE SET ${PAD_FIELDS.map((f) => `${f} = EXCLUDED.${f}`).join(", ")}, updated_at = now()`,
    [userId, ...PAD_FIELDS.map((f) => pad[f])],
  );
}
