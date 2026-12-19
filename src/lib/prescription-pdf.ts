import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { formatDate, todayISO } from "./format";
import { frequencyHint, medicineLine, patientSummary, prescriptionFileName } from "./patients-core";
import type { Pad, RecordDetail } from "./patients";

// A4 in points.
const W = 595.28;
const H = 841.89;
const M = 48; // margin
const INK = rgb(0.04, 0.04, 0.04);
const MUTE = rgb(0.42, 0.42, 0.42);
const LINE = rgb(0.85, 0.85, 0.85);

/** Builds the PDF of a written prescription, on the doctor's pad. */
export async function prescriptionPdf(record: RecordDetail, pad: Pad | null, fallbackName: string) {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const p = record.patient;
  const doctor = pad?.doctor_name || fallbackName;

  pdf.setTitle(`Prescription – ${p.name} – ${formatDate(record.visit_date)}`);
  pdf.setAuthor(doctor);
  pdf.setCreator("Sunflower Tools");

  let page!: PDFPage;
  let y = 0;

  // The standard fonts only cover Western characters: swap the common look-alikes, mark the rest.
  const safe = (font: PDFFont, s: string) =>
    s
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, "-")
      .replace(/₹/g, "Rs.")
      .replace(/\t/g, " ")
      .split("")
      .map((ch) => {
        try {
          font.encodeText(ch);
          return ch;
        } catch {
          return "?";
        }
      })
      .join("");

  const width = (text: string, font: PDFFont, size: number) => font.widthOfTextAtSize(safe(font, text), size);

  function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
    const lines: string[] = [];
    for (const para of text.split(/\r?\n/)) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (width(next, font, size) <= maxWidth || !line) line = next;
        else {
          lines.push(line);
          line = word;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  const draw = (text: string, x: number, yy: number, font: PDFFont, size: number, color = INK) =>
    page.drawText(safe(font, text), { x, y: yy, size, font, color });

  const rule = (yy: number, thickness = 1, color = LINE) =>
    page.drawLine({ start: { x: M, y: yy }, end: { x: W - M, y: yy }, thickness, color });

  /** Starts a new page when fewer than `need` points are left. */
  function ensure(need: number) {
    if (y - need >= M + 70) return;
    newPage(true);
  }

  function newPage(continued: boolean) {
    page = pdf.addPage([W, H]);
    y = H - M;
    if (continued) {
      draw(`${p.name} · ${formatDate(record.visit_date)} (continued)`, M, y - 10, regular, 9, MUTE);
      y -= 28;
      return;
    }

    // ── Letterhead ──
    draw(doctor, M, y - 18, bold, 18);
    let left = y - 36;
    for (const line of [pad?.qualifications, pad?.registration_no && `Reg. No. ${pad.registration_no}`]) {
      if (!line) continue;
      for (const l of wrap(line, regular, 10, 260)) {
        draw(l, M, left, regular, 10, MUTE);
        left -= 13;
      }
    }
    let right = y - 18;
    const rightLines: [string, PDFFont, number][] = [];
    if (pad?.clinic_name) rightLines.push([pad.clinic_name, bold, 11]);
    for (const l of pad?.address ? wrap(pad.address, regular, 9.5, 220) : []) rightLines.push([l, regular, 9.5]);
    if (pad?.phone) rightLines.push([`Ph: ${pad.phone}`, regular, 9.5]);
    for (const [text, font, size] of rightLines) {
      draw(text, W - M - width(text, font, size), right, font, size, font === bold ? INK : MUTE);
      right -= size + 3.5;
    }
    y = Math.min(left, right) - 6;
    rule(y, 2, INK);
    y -= 22;

    // ── Patient ──
    const date = `Date: ${formatDate(record.visit_date)}`;
    draw(p.name, M, y, bold, 12.5);
    draw(date, W - M - width(date, regular, 10.5), y, regular, 10.5);
    const summary = patientSummary(p, record.visit_date || todayISO());
    if (summary) {
      y -= 15;
      draw(summary, M, y, regular, 10, MUTE);
    }
    y -= 14;
    rule(y);
    y -= 22;
  }

  newPage(false);

  const section = (title: string, text: string | null) => {
    if (!text) return;
    ensure(34);
    draw(title.toUpperCase(), M, y, bold, 8.5, MUTE);
    y -= 14;
    for (const l of wrap(text, regular, 11, W - 2 * M)) {
      ensure(16);
      draw(l, M, y, regular, 11);
      y -= 15;
    }
    y -= 10;
  };

  section("Complaints", record.complaints);
  section("Diagnosis", record.diagnosis);

  if (record.medicines.length) {
    ensure(60);
    draw("Rx", M, y - 6, bold, 22);
    y -= 34;
    record.medicines.forEach((m, i) => {
      const num = `${i + 1}.`;
      const x = M + 22;
      const nameLines = wrap(m.name, bold, 12, W - M - x);
      const hint = frequencyHint(m.frequency);
      const detail = medicineLine(m).replace(m.frequency, hint ? `${m.frequency} (${hint})` : m.frequency);
      const detailLines = detail ? wrap(detail, regular, 10.5, W - M - x) : [];
      const noteLines = m.notes ? wrap(m.notes, italic, 10, W - M - x) : [];
      ensure(16 * nameLines.length + 14 * (detailLines.length + noteLines.length) + 10);
      draw(num, M + 2, y, bold, 12);
      for (const l of nameLines) {
        draw(l, x, y, bold, 12);
        y -= 16;
      }
      for (const l of detailLines) {
        draw(l, x, y, regular, 10.5);
        y -= 14;
      }
      for (const l of noteLines) {
        draw(l, x, y, italic, 10, MUTE);
        y -= 14;
      }
      y -= 8;
    });
    y -= 6;
  }

  section("Advice", record.advice);
  if (record.follow_up) section("Follow-up", `Please come back on ${formatDate(record.follow_up)}`);

  // ── Signature and footer on the last page ──
  ensure(40);
  const sigY = M + 44;
  const sigX = W - M - 170;
  page.drawLine({ start: { x: sigX, y: sigY }, end: { x: W - M, y: sigY }, thickness: 0.8, color: MUTE });
  const signName = doctor;
  draw(signName, W - M - width(signName, regular, 10), sigY - 14, regular, 10, MUTE);
  if (pad?.footer) {
    const lines = wrap(pad.footer, regular, 8.5, W - 2 * M);
    let fy = M - 4 + (lines.length - 1) * 11;
    for (const l of lines) {
      draw(l, (W - width(l, regular, 8.5)) / 2, fy, regular, 8.5, MUTE);
      fy -= 11;
    }
  }

  return pdf.save();
}

/** The prescription PDF as an HTTP response. ?download=1 to save. */
export async function prescriptionPdfResponse(req: Request, record: RecordDetail, pad: Pad | null, fallbackName: string) {
  const bytes = await prescriptionPdf(record, pad, fallbackName);
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${prescriptionFileName(record)}"`,
    },
  });
}
