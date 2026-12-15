import "server-only";
import type { PoolClient } from "pg";
import { sql, sqlOne, transaction } from "./db";
import { CATEGORIES } from "./constants";

/* ───────────────────────── Types ───────────────────────── */

export type DocumentRow = {
  id: string;
  title: string;
  category: string;
  holder: string | null;
  issuer: string | null;
  doc_number: string | null;
  issue_date: string | null;
  valid_from: string | null;
  expiry_date: string | null;
  remind_days: number;
  amount: number | null;
  currency: string | null;
  location: string | null;
  notes: string | null;
  is_favorite: boolean;
  created_at: Date;
  updated_at: Date;
};

export type DocumentListItem = DocumentRow & {
  tags: string[];
  page_count: number;
  cover_file_id: string | null;
  cover_mime: string | null;
};

export type DocumentFile = {
  id: string;
  position: number;
  mime_type: string;
  original_name: string | null;
  size_bytes: number;
  width: number | null;
  height: number | null;
  has_thumb: boolean;
};

export type DocumentDetail = DocumentRow & { tags: string[]; files: DocumentFile[] };

export type SearchFilters = {
  q?: string;
  tags?: string[];
  category?: string;
  status?: string;
  holder?: string;
  favorite?: boolean;
  uploadedFrom?: string; // YYYY-MM-DD
  uploadedTo?: string; // YYYY-MM-DD
  sort?: string;
  limit?: number;
  offset?: number;
};

/* ───────────────────────── Reads ───────────────────────── */

const LIST_COLUMNS = `
  d.*,
  COALESCE((SELECT array_agg(t.name ORDER BY lower(t.name))
              FROM document_tags dt JOIN tags t ON t.id = dt.tag_id
             WHERE dt.document_id = d.id), '{}') AS tags,
  (SELECT count(*)::int FROM document_files f WHERE f.document_id = d.id) AS page_count,
  cover.id AS cover_file_id,
  cover.mime_type AS cover_mime`;

const COVER_JOIN = `
  LEFT JOIN LATERAL (
    SELECT f.id, f.mime_type FROM document_files f
     WHERE f.document_id = d.id
     ORDER BY f.position, f.created_at
     LIMIT 1
  ) cover ON true`;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => "\\" + m);

export async function searchDocuments(userId: string, f: SearchFilters) {
  const params: unknown[] = [userId];
  const where: string[] = ["d.user_id = $1"];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  const q = f.q?.trim();
  if (q) {
    // Every word must match somewhere: title, number, issuer, holder, notes or a tag.
    for (const word of q.split(/\s+/).slice(0, 8)) {
      const like = p(`%${escapeLike(word)}%`);
      where.push(`(
        d.title ILIKE ${like} OR d.doc_number ILIKE ${like} OR d.issuer ILIKE ${like}
        OR d.holder ILIKE ${like} OR d.notes ILIKE ${like} OR d.location ILIKE ${like}
        OR EXISTS (SELECT 1 FROM document_tags dt JOIN tags t ON t.id = dt.tag_id
                    WHERE dt.document_id = d.id AND t.name ILIKE ${like})
      )`);
    }
  }

  const tags = (f.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (tags.length) {
    // Documents that carry ALL selected tags.
    where.push(`d.id IN (
      SELECT dt.document_id FROM document_tags dt JOIN tags t ON t.id = dt.tag_id
       WHERE t.user_id = $1 AND lower(t.name) = ANY(${p(tags)}::text[])
       GROUP BY dt.document_id
      HAVING count(DISTINCT lower(t.name)) = ${p(new Set(tags).size)}
    )`);
  }

  if (f.category && CATEGORIES.some((c) => c.value === f.category)) {
    where.push(`d.category = ${p(f.category)}`);
  }
  if (f.holder) where.push(`lower(d.holder) = lower(${p(f.holder)})`);
  if (f.favorite) where.push("d.is_favorite");

  switch (f.status) {
    case "expired":
      where.push("d.expiry_date < current_date");
      break;
    case "expiring":
      where.push("d.expiry_date >= current_date AND d.expiry_date <= current_date + d.remind_days");
      break;
    case "valid":
      where.push("d.expiry_date > current_date + d.remind_days");
      break;
    case "none":
      where.push("d.expiry_date IS NULL");
      break;
  }

  const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  if (isDate(f.uploadedFrom)) where.push(`d.created_at >= ${p(f.uploadedFrom)}::date`);
  if (isDate(f.uploadedTo)) where.push(`d.created_at < ${p(f.uploadedTo)}::date + 1`);

  const orderBy =
    {
      oldest: "d.created_at ASC",
      name: "lower(d.title) ASC, d.created_at DESC",
      expiry: "d.expiry_date ASC NULLS LAST, d.created_at DESC",
    }[f.sort ?? ""] ?? "d.created_at DESC";

  const limit = Math.min(Math.max(f.limit ?? 50, 1), 200);
  const offset = Math.max(f.offset ?? 0, 0);

  const rows = await sql<DocumentListItem & { total: number }>(
    `SELECT ${LIST_COLUMNS}, count(*) OVER()::int AS total
       FROM documents d ${COVER_JOIN}
      WHERE ${where.join(" AND ")}
      ORDER BY ${orderBy}
      LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return { items: rows, total: rows[0]?.total ?? 0 };
}

export async function getDocument(userId: string, id: string): Promise<DocumentDetail | null> {
  if (!isUuid(id)) return null;
  const doc = await sqlOne<DocumentRow & { tags: string[] }>(
    `SELECT d.*,
            COALESCE((SELECT array_agg(t.name ORDER BY lower(t.name))
                        FROM document_tags dt JOIN tags t ON t.id = dt.tag_id
                       WHERE dt.document_id = d.id), '{}') AS tags
       FROM documents d
      WHERE d.id = $1 AND d.user_id = $2`,
    [id, userId],
  );
  if (!doc) return null;
  const files = await sql<DocumentFile>(
    `SELECT id, position, mime_type, original_name, size_bytes::int, width, height,
            (thumb_key IS NOT NULL) AS has_thumb
       FROM document_files WHERE document_id = $1
      ORDER BY position, created_at`,
    [id],
  );
  return { ...doc, files };
}

export async function listTags(userId: string) {
  return sql<{ name: string; count: number }>(
    `SELECT t.name, count(dt.document_id)::int AS count
       FROM tags t LEFT JOIN document_tags dt ON dt.tag_id = t.id
      WHERE t.user_id = $1
      GROUP BY t.id
      ORDER BY count(dt.document_id) DESC, lower(t.name)`,
    [userId],
  );
}

export async function listHolders(userId: string) {
  const rows = await sql<{ holder: string }>(
    `SELECT DISTINCT ON (lower(holder)) holder FROM documents
      WHERE user_id = $1 AND holder IS NOT NULL AND holder <> ''
      ORDER BY lower(holder)`,
    [userId],
  );
  return rows.map((r) => r.holder);
}

export async function documentStats(userId: string) {
  const row = await sqlOne<{ total: number; expiring: number; expired: number; favorites: number }>(
    `SELECT count(*)::int AS total,
            count(*) FILTER (WHERE expiry_date >= current_date
                               AND expiry_date <= current_date + remind_days)::int AS expiring,
            count(*) FILTER (WHERE expiry_date < current_date)::int AS expired,
            count(*) FILTER (WHERE is_favorite)::int AS favorites
       FROM documents WHERE user_id = $1`,
    [userId],
  );
  return row ?? { total: 0, expiring: 0, expired: 0, favorites: 0 };
}

export async function getFileForUser(userId: string, fileId: string) {
  if (!isUuid(fileId)) return null;
  return sqlOne<{ storage_key: string; thumb_key: string | null; mime_type: string; original_name: string | null }>(
    `SELECT f.storage_key, f.thumb_key, f.mime_type, f.original_name
       FROM document_files f JOIN documents d ON d.id = f.document_id
      WHERE f.id = $1 AND d.user_id = $2`,
    [fileId, userId],
  );
}

export async function ownsDocument(userId: string, id: string) {
  if (!isUuid(id)) return false;
  return !!(await sqlOne("SELECT 1 FROM documents WHERE id = $1 AND user_id = $2", [id, userId]));
}

/* ───────────────────────── Writes ───────────────────────── */

export type DocumentInput = {
  title: string;
  category: string;
  holder: string | null;
  issuer: string | null;
  doc_number: string | null;
  issue_date: string | null;
  valid_from: string | null;
  expiry_date: string | null;
  remind_days: number;
  amount: number | null;
  currency: string | null;
  location: string | null;
  notes: string | null;
  is_favorite: boolean;
  tags: string[];
};

/** Validates untrusted JSON. Returns the clean input or an error message. */
export function parseDocumentInput(body: unknown): { ok: true; data: DocumentInput } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid request" };
  const b = body as Record<string, unknown>;
  const str = (k: string, max = 200) => {
    const v = typeof b[k] === "string" ? (b[k] as string).trim().slice(0, max) : "";
    return v || null;
  };
  const date = (k: string) => {
    const v = str(k, 10);
    return v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null;
  };

  const title = str("title");
  if (!title) return { ok: false, error: "Please give the document a name" };

  const category = CATEGORIES.some((c) => c.value === b.category) ? (b.category as string) : "other";
  const valid_from = date("valid_from");
  const expiry_date = date("expiry_date");
  if (valid_from && expiry_date && valid_from > expiry_date) {
    return { ok: false, error: "“Valid from” must be before the expiry date" };
  }

  const remind = Number(b.remind_days);
  const amountRaw = b.amount === "" || b.amount == null ? null : Number(b.amount);
  if (amountRaw !== null && !Number.isFinite(amountRaw)) return { ok: false, error: "Amount must be a number" };

  const tags = Array.isArray(b.tags)
    ? [
        ...new Map(
          b.tags
            .filter((t): t is string => typeof t === "string")
            .map((t) => t.trim().replace(/\s+/g, " ").slice(0, 40))
            .filter(Boolean)
            .map((t) => [t.toLowerCase(), t] as const),
        ).values(),
      ].slice(0, 30)
    : [];

  return {
    ok: true,
    data: {
      title,
      category,
      holder: str("holder", 80),
      issuer: str("issuer", 120),
      doc_number: str("doc_number", 80),
      issue_date: date("issue_date"),
      valid_from,
      expiry_date,
      remind_days: Number.isInteger(remind) && remind >= 0 && remind <= 365 ? remind : 30,
      amount: amountRaw,
      currency: str("currency", 3)?.toUpperCase() ?? null,
      location: str("location", 120),
      notes: str("notes", 5000),
      is_favorite: b.is_favorite === true,
      tags,
    },
  };
}

async function setTags(client: PoolClient, userId: string, documentId: string, tags: string[]) {
  await client.query("DELETE FROM document_tags WHERE document_id = $1", [documentId]);
  if (tags.length) {
    await client.query(
      `WITH input AS (SELECT DISTINCT ON (lower(n)) n FROM unnest($2::text[]) AS n),
            upserted AS (
              INSERT INTO tags (user_id, name) SELECT $1, n FROM input
              ON CONFLICT (user_id, lower(name)) DO UPDATE SET name = tags.name
              RETURNING id
            )
       INSERT INTO document_tags (document_id, tag_id) SELECT $3, id FROM upserted`,
      [userId, tags, documentId],
    );
  }
  // Drop tags no document uses any more.
  await client.query(
    `DELETE FROM tags t WHERE t.user_id = $1
        AND NOT EXISTS (SELECT 1 FROM document_tags dt WHERE dt.tag_id = t.id)`,
    [userId],
  );
}

const FIELD_ORDER = [
  "title", "category", "holder", "issuer", "doc_number", "issue_date", "valid_from",
  "expiry_date", "remind_days", "amount", "currency", "location", "notes", "is_favorite",
] as const;

export async function createDocument(userId: string, input: DocumentInput) {
  return transaction(async (client) => {
    const values = FIELD_ORDER.map((k) => input[k]);
    const placeholders = FIELD_ORDER.map((_, i) => `$${i + 2}`).join(", ");
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO documents (user_id, ${FIELD_ORDER.join(", ")})
       VALUES ($1, ${placeholders}) RETURNING id`,
      [userId, ...values],
    );
    await setTags(client, userId, rows[0].id, input.tags);
    return rows[0].id;
  });
}

/** Updates metadata and removes the given pages. Returns storage keys to delete. */
export async function updateDocument(
  userId: string,
  id: string,
  input: DocumentInput,
  removeFileIds: string[] = [],
): Promise<string[] | null> {
  return transaction(async (client) => {
    const sets = FIELD_ORDER.map((k, i) => `${k} = $${i + 3}`).join(", ");
    const res = await client.query(
      `UPDATE documents SET ${sets}, updated_at = now() WHERE id = $1 AND user_id = $2`,
      [id, userId, ...FIELD_ORDER.map((k) => input[k])],
    );
    if (res.rowCount === 0) return null;
    await setTags(client, userId, id, input.tags);

    const ids = removeFileIds.filter(isUuid);
    if (!ids.length) return [];
    const { rows } = await client.query<{ storage_key: string; thumb_key: string | null }>(
      `DELETE FROM document_files WHERE document_id = $1 AND id = ANY($2::uuid[])
       RETURNING storage_key, thumb_key`,
      [id, ids],
    );
    return rows.flatMap((r) => [r.storage_key, r.thumb_key ?? ""]).filter(Boolean);
  });
}

export async function setFavorite(userId: string, id: string, favorite: boolean) {
  if (!isUuid(id)) return;
  await sql("UPDATE documents SET is_favorite = $3 WHERE id = $1 AND user_id = $2", [id, userId, favorite]);
}

/** Deletes a document. Returns storage keys to delete, or null if not found. */
export async function deleteDocument(userId: string, id: string): Promise<string[] | null> {
  if (!isUuid(id)) return null;
  return transaction(async (client) => {
    const { rows: files } = await client.query<{ storage_key: string; thumb_key: string | null }>(
      `SELECT f.storage_key, f.thumb_key FROM document_files f
         JOIN documents d ON d.id = f.document_id
        WHERE d.id = $1 AND d.user_id = $2`,
      [id, userId],
    );
    const res = await client.query("DELETE FROM documents WHERE id = $1 AND user_id = $2", [id, userId]);
    if (res.rowCount === 0) return null;
    await client.query(
      `DELETE FROM tags t WHERE t.user_id = $1
          AND NOT EXISTS (SELECT 1 FROM document_tags dt WHERE dt.tag_id = t.id)`,
      [userId],
    );
    return files.flatMap((r) => [r.storage_key, r.thumb_key ?? ""]).filter(Boolean);
  });
}

export async function addFile(
  documentId: string,
  file: {
    storage_key: string;
    thumb_key: string | null;
    mime_type: string;
    original_name: string | null;
    size_bytes: number;
    width: number | null;
    height: number | null;
  },
) {
  const row = await sqlOne<{ id: string }>(
    `INSERT INTO document_files
       (document_id, position, storage_key, thumb_key, mime_type, original_name, size_bytes, width, height)
     VALUES ($1, (SELECT COALESCE(max(position) + 1, 0) FROM document_files WHERE document_id = $1),
             $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [documentId, file.storage_key, file.thumb_key, file.mime_type, file.original_name, file.size_bytes, file.width, file.height],
  );
  await sql("UPDATE documents SET updated_at = now() WHERE id = $1", [documentId]);
  return row!.id;
}

/** Sets page order. `fileIds` is the full desired order. */
export async function reorderFiles(userId: string, documentId: string, fileIds: string[]) {
  const ids = fileIds.filter(isUuid);
  await sql(
    `UPDATE document_files f SET position = o.ord - 1
       FROM unnest($3::uuid[]) WITH ORDINALITY AS o(id, ord), documents d
      WHERE f.id = o.id AND f.document_id = $2 AND d.id = f.document_id AND d.user_id = $1`,
    [userId, documentId, ids],
  );
}

export function isUuid(s: unknown): s is string {
  return typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}
