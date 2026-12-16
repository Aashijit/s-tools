-- Documents: family members instead of free-text "holder", user-defined categories,
-- and custom detail fields (name + value) instead of fixed "more details" columns.

-- ───────────── Family members ─────────────
CREATE TABLE family_members (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  relation    text NOT NULL DEFAULT 'other'
              CHECK (relation IN ('spouse', 'child', 'parent', 'sibling', 'grandparent', 'in_law', 'other')),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX family_members_user_name_key ON family_members (user_id, lower(name));

ALTER TABLE documents ADD COLUMN holder_id uuid REFERENCES family_members(id) ON DELETE SET NULL;

-- Existing free-text holders become members ("Me"/"Myself"/the user's own name mean the user: NULL).
INSERT INTO family_members (user_id, name)
SELECT DISTINCT ON (d.user_id, lower(btrim(d.holder))) d.user_id, btrim(d.holder)
  FROM documents d JOIN users u ON u.id = d.user_id
 WHERE btrim(coalesce(d.holder, '')) <> ''
   AND lower(btrim(d.holder)) NOT IN ('me', 'myself', 'self', lower(u.name))
 ORDER BY d.user_id, lower(btrim(d.holder));

UPDATE documents d SET holder_id = m.id
  FROM family_members m
 WHERE m.user_id = d.user_id AND lower(m.name) = lower(btrim(d.holder));

ALTER TABLE documents DROP COLUMN holder;
CREATE INDEX documents_holder_idx ON documents (holder_id) WHERE holder_id IS NOT NULL;

-- ───────────── Custom categories ─────────────
-- documents.category holds a built-in slug (see src/lib/constants.ts) or the id of one of these.
CREATE TABLE document_categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX document_categories_user_name_key ON document_categories (user_id, lower(name));

-- ───────────── Custom detail fields ─────────────
CREATE TABLE document_fields (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  position     integer NOT NULL DEFAULT 0,
  label        text NOT NULL,
  value        text NOT NULL
);
CREATE INDEX document_fields_doc_idx ON document_fields (document_id, position);
CREATE INDEX document_fields_value_trgm_idx ON document_fields USING gin (value gin_trgm_ops);

-- Move the old fixed columns into fields, in the order the form showed them.
INSERT INTO document_fields (document_id, position, label, value)
SELECT id, 0, 'Document number', doc_number FROM documents WHERE btrim(coalesce(doc_number, '')) <> ''
UNION ALL
SELECT id, 1, 'Issued by', issuer FROM documents WHERE btrim(coalesce(issuer, '')) <> ''
UNION ALL
SELECT id, 2, 'Amount', btrim(to_char(amount, 'FM999999999990.00') || ' ' || coalesce(currency, ''))
  FROM documents WHERE amount IS NOT NULL
UNION ALL
SELECT id, 3, 'Kept at', location FROM documents WHERE btrim(coalesce(location, '')) <> '';

ALTER TABLE documents
  DROP COLUMN doc_number,
  DROP COLUMN issuer,
  DROP COLUMN amount,
  DROP COLUMN currency,
  DROP COLUMN location;
