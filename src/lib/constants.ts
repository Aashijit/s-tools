export type CategoryOption = { value: string; label: string; hint?: string; group: "professional" | "personal" | "custom" };

/** Built-in categories. Users can add their own (stored by id in document_categories). */
export const CATEGORIES = [
  // Professional — for doctors
  { value: "registration", label: "Medical registration", hint: "Council registration, licence renewals", group: "professional" },
  { value: "qualifications", label: "Degrees & certificates", hint: "MBBS, MD/MS, diplomas, fellowships", group: "professional" },
  { value: "cme", label: "CME & training", hint: "CME credits, workshops, BLS/ACLS", group: "professional" },
  { value: "appointments", label: "Hospital appointments", hint: "Offer letters, contracts, privileges", group: "professional" },
  { value: "indemnity", label: "Professional indemnity", hint: "Malpractice insurance", group: "professional" },
  { value: "clinic", label: "Clinic & practice", hint: "Clinic licence, trade licence, BMW, fire NOC", group: "professional" },
  { value: "research", label: "Research & publications", hint: "Papers, ethics approvals, conferences", group: "professional" },
  { value: "memberships", label: "Memberships", hint: "IMA, specialty societies", group: "professional" },
  { value: "work", label: "Pay & tax", hint: "Payslips, Form 16, TDS certificates", group: "professional" },
  // Personal
  { value: "identity", label: "Identity", hint: "Passport, Aadhaar, PAN, driving licence", group: "personal" },
  { value: "medical", label: "Health records", hint: "Prescriptions, reports, vaccinations", group: "personal" },
  { value: "insurance", label: "Insurance", hint: "Health, life, car, home", group: "personal" },
  { value: "finance", label: "Finance", hint: "Bank, investments, loans", group: "personal" },
  { value: "bills", label: "Bills", hint: "Utilities, phone, rent", group: "personal" },
  { value: "receipts", label: "Receipts", hint: "Purchases", group: "personal" },
  { value: "warranty", label: "Warranty", hint: "Products, appliances", group: "personal" },
  { value: "vehicle", label: "Vehicle", hint: "RC, PUC, service", group: "personal" },
  { value: "property", label: "Property", hint: "Lease, deed, tax", group: "personal" },
  { value: "education", label: "School & education", hint: "Certificates, mark sheets", group: "personal" },
  { value: "travel", label: "Travel", hint: "Tickets, visas, bookings", group: "personal" },
  { value: "other", label: "Other", hint: "Everything else", group: "personal" },
] as const satisfies readonly CategoryOption[];

export type Category = (typeof CATEGORIES)[number]["value"];

export const isBuiltinCategory = (v: unknown): v is Category => CATEGORIES.some((c) => c.value === v);

/** Built-in plus the user's own categories, ready for a picker. */
export function categoryOptions(custom: { id: string; name: string }[]): CategoryOption[] {
  return [...CATEGORIES, ...custom.map((c) => ({ value: c.id, label: c.name, group: "custom" as const }))];
}

/** Label for a category value; pass the user's own categories to resolve custom ones. */
export const categoryLabel = (v: string, custom: { id: string; name: string }[] = []) =>
  CATEGORIES.find((c) => c.value === v)?.label ?? custom.find((c) => c.id === v)?.name ?? "Other";

/* ───────────── Family members ───────────── */

export const RELATIONS = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "grandparent", label: "Grandparent" },
  { value: "in_law", label: "In-law" },
  { value: "other", label: "Other" },
] as const;
export type Relation = (typeof RELATIONS)[number]["value"];
export const relationLabel = (v: string) => RELATIONS.find((r) => r.value === v)?.label ?? "Other";

export type Member = { id: string; name: string; relation: string };

/* ───────────── Custom detail fields ───────────── */

const COMMON_FIELDS = ["Document number", "Issued by", "Amount", "Kept at"];

/** Suggested detail names per category: one tap adds a row with that name. */
export const FIELD_SUGGESTIONS: Record<string, string[]> = {
  registration: ["Registration number", "Medical council", "Valid till", "Renewal fee", "Kept at"],
  qualifications: ["Degree", "University", "Year of passing", "Roll number", "Kept at"],
  cme: ["Credit hours", "Organised by", "Certificate number", "Council"],
  appointments: ["Hospital", "Department", "Designation", "Employee ID", "Notice period"],
  indemnity: ["Policy number", "Insurer", "Sum insured", "Premium", "Agent contact"],
  clinic: ["Licence number", "Issued by", "Renewal fee", "Clinic address"],
  research: ["Journal", "DOI", "Ethics approval number", "Co-authors"],
  memberships: ["Membership number", "Society", "Membership type", "Renewal fee"],
  work: ["Employer", "Financial year", "PAN", "Amount"],
  identity: ["Document number", "Name on document", "Place of issue", "Kept at"],
  medical: ["Patient", "Doctor", "Hospital", "Patient ID"],
  insurance: ["Policy number", "Insurer", "Sum insured", "Premium", "Agent contact"],
  finance: ["Account number", "Bank", "Branch", "IFSC", "Amount"],
  bills: ["Account number", "Provider", "Amount", "Due date"],
  receipts: ["Shop", "Amount", "Invoice number"],
  warranty: ["Product", "Serial number", "Shop", "Service contact"],
  vehicle: ["Registration number", "Chassis number", "Insurer", "Policy number"],
  property: ["Property address", "Survey number", "Owner", "Kept at"],
  education: ["School / college", "Class / year", "Roll number"],
  travel: ["PNR / booking ref.", "Airline / train", "Visa number"],
};
export const fieldSuggestions = (category: string) => FIELD_SUGGESTIONS[category] ?? COMMON_FIELDS;

export const SORTS = [
  { value: "newest", label: "Newest upload" },
  { value: "oldest", label: "Oldest upload" },
  { value: "name", label: "Name A–Z" },
  { value: "expiry", label: "Expiry date" },
] as const;

export const STATUSES = [
  { value: "expiring", label: "Expiring soon" },
  { value: "expired", label: "Expired" },
  { value: "valid", label: "Valid" },
  { value: "none", label: "No expiry" },
] as const;
