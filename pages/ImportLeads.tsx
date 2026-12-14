import { useState } from "react";
import { Link } from "react-router-dom";
import { leadInput, type LeadInput } from "../shared";
import { useWorkspace } from "../workspace";

const fields = [
  "name",
  "company",
  "email",
  "phone",
  "status",
  "value",
  "tags",
] as const;
type Field = (typeof fields)[number];
type Mapping = Partial<Record<Field, number>>;

const columnAliases: Record<Field, string[]> = {
  name: ["full name", "contact name", "lead name"],
  company: ["company name", "organization", "organisation", "account name"],
  email: ["email address", "e-mail", "work email"],
  phone: ["phone number", "telephone", "mobile phone"],
  status: ["lead status"],
  value: ["value (usd)", "deal value", "amount"],
  tags: ["labels", "contact tags", "lead tags"],
};

function suggestedMapping(headers: string[]): Mapping {
  const normalized = headers.map((header) =>
    header.trim().toLowerCase().replace(/[_-]+/g, " "),
  );
  return Object.fromEntries(
    fields.flatMap((field) => {
      const canonical = normalized.indexOf(field);
      const index =
        canonical >= 0
          ? canonical
          : normalized.findIndex((header) =>
              columnAliases[field].some(
                (alias) => alias.replace(/[_-]+/g, " ") === header,
              ),
            );
      return index < 0 ? [] : [[field, index]];
    }),
  );
}

export function parseCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let quoted = false;
  let closed = false;
  const endField = () => {
    row.push(value);
    value = "";
    closed = false;
  };
  const endRow = () => {
    endField();
    if (row.some((cell) => cell.trim())) rows.push(row);
    row = [];
  };
  const csv = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < csv.length; i++) {
    const character = csv[i];
    if (quoted) {
      if (character !== '"') value += character;
      else if (csv[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (character === ",") endField();
    else if (character === "\n" || character === "\r") {
      if (character === "\r" && csv[i + 1] === "\n") i++;
      endRow();
    } else if (closed) throw new Error("Unexpected text after a quoted field.");
    else if (character === '"') {
      if (value) throw new Error("Unexpected quote in the CSV.");
      quoted = true;
    } else value += character;
  }
  if (quoted) throw new Error("The CSV has an unclosed quoted field.");
  endRow();
  return rows;
}

export default function ImportLeads() {
  const { data, mutate } = useWorkspace();
  const [table, setTable] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [headers, ...rows] = table;
  const seen = new Set(data.leads.map((lead) => lead.email.toLowerCase()));
  const required =
    mapping.name !== undefined &&
    mapping.company !== undefined &&
    mapping.email !== undefined;
  const mapped = fields.flatMap((field) =>
    mapping[field] === undefined ? [] : [mapping[field]],
  );
  const duplicateMapping = new Set(mapped).size !== mapped.length;
  const preview =
    required && !duplicateMapping
      ? rows.map((row, index) => {
          const field = (name: Field) =>
            mapping[name] === undefined
              ? ""
              : (row[mapping[name]!] ?? "").trim();
          if (row.length !== headers?.length)
            return {
              index,
              label: field("email"),
              message: "Wrong number of columns",
            };
          const status = field("status").toLowerCase();
          const result = leadInput.safeParse({
            name: field("name"),
            company: field("company"),
            email: field("email").toLowerCase(),
            phone: field("phone"),
            status: status ? status[0]!.toUpperCase() + status.slice(1) : "New",
            value: field("value") ? Number(field("value")) : 0,
            tags: (field("tags") || "")
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
          });
          if (!result.success)
            return {
              index,
              label: field("email"),
              message: `Check ${result.error.issues[0]?.path.join(".") || "the row"}`,
            };
          if (seen.has(result.data.email))
            return {
              index,
              label: result.data.email,
              message: "Duplicate email",
            };
          seen.add(result.data.email);
          return {
            index,
            label: result.data.email,
            message: "Ready",
            lead: result.data,
          };
        })
      : [];
  const valid = preview.flatMap((row): LeadInput[] =>
    row.lead ? [row.lead] : [],
  );
  return (
    <section className="space-y-5 max-w-4xl">
      <Link className="underline" to="/leads">
        ← Leads
      </Link>
      <h2 className="text-2xl font-semibold">Import leads</h2>
      <p>
        Choose a CSV with a header row and up to 500 leads. Name, company, and
        email are required. Duplicate emails are skipped.
      </p>
      <label className="block">
        CSV file
        <input
          className="block mt-2"
          type="file"
          accept=".csv,text/csv"
          disabled={busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            setError("");
            setDone(false);
            setTable([]);
            setMapping({});
            if (!file) return;
            setBusy(true);
            try {
              if (file.size > 1048576)
                throw new Error("Choose a file smaller than 1 MB.");
              const parsed = parseCsv(await file.text());
              const header = parsed[0];
              if (
                !header ||
                parsed.length < 2 ||
                parsed.length > 501 ||
                header.length > 100
              )
                throw new Error(
                  "Use a header with up to 100 columns and 1 to 500 data rows.",
                );
              setTable(parsed);
              setMapping(suggestedMapping(header));
            } catch (error) {
              setError((error as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p role="status">
          Import complete.{" "}
          <Link className="underline" to="/leads">
            View leads
          </Link>
        </p>
      )}
      {headers && !done && (
        <div className="card space-y-4">
          <h3 className="font-semibold">Map CSV columns</h3>
          <fieldset className="grid sm:grid-cols-2 gap-3" disabled={busy}>
            {fields.map((field) => (
              <label key={field} className="capitalize">
                {field}
                <select
                  value={mapping[field] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setMapping({
                      ...mapping,
                      [field]: value === "" ? undefined : Number(value),
                    });
                  }}
                >
                  <option value="">Unmapped</option>
                  {headers.map((title, index) => (
                    <option value={index} key={index}>
                      {title || `Column ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
          {duplicateMapping ? (
            <p role="alert" className="error">
              Map each CSV column to one field.
            </p>
          ) : required ? (
            <div className="space-y-3">
              <h3 className="font-semibold">Preview</h3>
              <p>
                {valid.length} ready · {preview.length - valid.length} skipped
              </p>
              <ul
                className="max-h-72 overflow-auto divide-y divide-line"
                aria-label="Import preview"
              >
                {preview.map((row) => (
                  <li className="py-2 break-words" key={row.index}>
                    <p>
                      Row {row.index + 2} · {row.label || "No email"} ·{" "}
                      {row.message}
                    </p>
                    {row.lead && (
                      <p className="text-sm">
                        {row.lead.name} · {row.lead.company} · {row.lead.status}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
              <button
                className="btn"
                disabled={busy || !valid.length}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await mutate("leads/import", "POST", valid);
                    setDone(true);
                  } catch (error) {
                    setError((error as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Import {valid.length} leads
              </button>
            </div>
          ) : (
            <p>
              Map the name, company, and email columns to preview the import.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
