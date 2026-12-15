export const CATEGORIES = [
  { value: "identity", label: "Identity", hint: "Passport, ID card, licence" },
  { value: "insurance", label: "Insurance", hint: "Health, car, home" },
  { value: "medical", label: "Medical", hint: "Prescriptions, reports" },
  { value: "finance", label: "Finance", hint: "Bank, tax, loans" },
  { value: "bills", label: "Bills", hint: "Utilities, phone, rent" },
  { value: "receipts", label: "Receipts", hint: "Purchases" },
  { value: "warranty", label: "Warranty", hint: "Products, appliances" },
  { value: "vehicle", label: "Vehicle", hint: "Registration, service" },
  { value: "property", label: "Property", hint: "Lease, deed" },
  { value: "education", label: "Education", hint: "Certificates, grades" },
  { value: "work", label: "Work", hint: "Contracts, payslips" },
  { value: "travel", label: "Travel", hint: "Tickets, visas, bookings" },
  { value: "other", label: "Other", hint: "Everything else" },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];

export const categoryLabel = (v: string) => CATEGORIES.find((c) => c.value === v)?.label ?? "Other";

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
