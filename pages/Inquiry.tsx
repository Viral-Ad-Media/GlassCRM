import { inquiryInput } from "../inquiry";
import { getCountries, getCountryCallingCode } from "libphonenumber-js/min";
import { MeetingLocation } from "../components/MeetingLocation";
import { useEffect, useState } from "react";
import {
  qualificationInput,
  qualificationQuestions,
  type MeetingDetails,
} from "../shared";

async function submit<T>(path: string, data: unknown) {
  const endpoint = new URL(`/api/public/${path}`, window.location.origin);
  const workspace = new URLSearchParams(window.location.search).get(
    "workspace",
  );
  if (path === "inquiries" && workspace)
    endpoint.searchParams.set("workspace", workspace);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok)
    throw new Error(result.error ?? "Request unavailable. Please try again.");
  return result;
}

function formatSlot(slot: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(slot));
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const callingCountries = getCountries()
  .map((code) => ({
    code,
    name: countryNames.of(code) ?? code,
    dial: getCountryCallingCode(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function Inquiry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <main className="min-h-screen login-page grid place-items-center p-4">
      <section className="card w-full max-w-xl space-y-4">
        <a className="login-home" href="/">
          ← GlassCRM home
        </a>
        <h1 className="text-2xl font-semibold">Tell us what you need</h1>
        {sent ? (
          <p role="status">
            Inquiry received. Check your email for your private booking link.
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const params = new URLSearchParams(window.location.search);
              const source = [params.get("source"), params.get("utm_source")]
                .map((value) => value?.trim())
                .find((value) => value && /^[a-z0-9 _-]{1,60}$/i.test(value));
              const parsed = inquiryInput.safeParse({
                ...Object.fromEntries(form),
                source,
              });
              if (!parsed.success) {
                setError(
                  parsed.error.issues.find((issue) => issue.path[0] === "phone")
                    ?.message ?? "Check your details and try again.",
                );
                return;
              }
              setError("");
              setBusy(true);
              try {
                await submit("inquiries", parsed.data);
                setSent(true);
              } catch (error) {
                setError(
                  error instanceof SyntaxError
                    ? "Online inquiries are currently unavailable."
                    : (error as Error).message,
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <fieldset className="space-y-3" disabled={busy}>
              <label className="block">
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={200}
                />
              </label>
              <label className="block">
                Company
                <input
                  name="company"
                  autoComplete="organization"
                  required
                  maxLength={200}
                />
              </label>
              <label className="block">
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block min-w-0">
                  Phone country
                  <select name="phoneCountry" required defaultValue="">
                    <option value="">Choose a country</option>
                    {callingCountries.map((country) => (
                      <option key={country.code} value={country.code}>
                        {country.name} (+{country.dial})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block min-w-0">
                  Phone number
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel-national"
                    required
                    maxLength={40}
                  />
                </label>
              </div>
              <label className="block">
                What are you looking for?
                <textarea
                  className="block w-full rounded border border-line p-2"
                  name="message"
                  rows={4}
                  required
                  maxLength={1500}
                />
              </label>
              <p className="text-sm">
                We’ll use your email to confirm your appointment and your number
                if you book a phone call.
              </p>
              <button className="btn">
                {busy ? "Sending…" : "Send inquiry"}
              </button>
            </fieldset>
            {error && (
              <p className="error" role="alert">
                {error}{" "}
                <a href="/contact" className="underline">
                  Other ways to contact us
                </a>
              </p>
            )}
          </form>
        )}
      </section>
    </main>
  );
}

type Availability = {
  slots: string[];
  startsAt: string | null;
  qualificationSubmitted: boolean;
  qualificationOpen: boolean;
  meeting?: MeetingDetails;
};

function PreCallQuestions({
  token,
  onSaved,
}: {
  token: string;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={async (event) => {
        event.preventDefault();
        const parsed = qualificationInput.safeParse(
          Object.fromEntries(new FormData(event.currentTarget)),
        );
        if (!parsed.success) {
          setError("Answer all three questions before continuing.");
          return;
        }
        setError("");
        setBusy(true);
        try {
          await submit("booking/qualification", {
            token,
            answers: parsed.data,
          });
          onSaved();
        } catch (error) {
          setError(
            error instanceof SyntaxError
              ? "The questionnaire is temporarily unavailable."
              : (error as Error).message,
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2 className="text-lg font-semibold">A few details before we talk</h2>
      <p>Tell us what you need so we can prepare for your introduction.</p>
      <fieldset className="space-y-3" disabled={busy}>
        {qualificationQuestions.map(([name, label]) => (
          <label key={name} className="block">
            {label}
            {name === "needs" ? (
              <textarea
                name={name}
                rows={4}
                required
                maxLength={1000}
                className="block w-full rounded border border-line p-2"
              />
            ) : (
              <input
                name={name}
                required
                maxLength={name === "budget" ? 120 : 200}
                placeholder={
                  name === "budget"
                    ? "Include the currency, or say Not decided"
                    : "e.g. In the next 4 weeks"
                }
              />
            )}
          </label>
        ))}
        <button className="btn">{busy ? "Saving…" : "Save answers"}</button>
      </fieldset>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function Booking() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [availability, setAvailability] = useState<Availability>();
  const [slot, setSlot] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    void submit<Availability>("booking", { token })
      .then((result) => {
        if (active) setAvailability(result);
      })
      .catch((error: Error) => {
        if (active)
          setError(
            error instanceof SyntaxError
              ? "Booking is temporarily unavailable."
              : error.message,
          );
      });
    return () => {
      active = false;
    };
  }, [token]);
  return (
    <main className="min-h-screen login-page grid place-items-center p-4">
      <section className="card w-full max-w-xl space-y-4">
        <a className="login-home" href="/">
          ← GlassCRM home
        </a>
        <h1 className="text-2xl font-semibold">
          Book a 30-minute introduction
        </h1>
        {!token && (
          <p>
            Open the private booking link from your inquiry email.{" "}
            <a className="underline" href="/inquire">
              Send an inquiry
            </a>
          </p>
        )}
        {token && !availability && !error && (
          <p role="status">Loading available times…</p>
        )}
        {availability?.startsAt && (
          <div className="space-y-2 rounded-md border border-line p-3">
            <p role="status">
              Booked for {formatSlot(availability.startsAt)}. Check your email
              for confirmation.
            </p>
            <MeetingLocation meeting={availability.meeting} />
          </div>
        )}
        {availability?.qualificationOpen &&
          !availability.qualificationSubmitted && (
            <PreCallQuestions
              token={token}
              onSaved={() =>
                setAvailability(
                  (current) =>
                    current && { ...current, qualificationSubmitted: true },
                )
              }
            />
          )}
        {availability &&
          !availability.startsAt &&
          availability.qualificationSubmitted &&
          (availability.slots.length ? (
            <form
              className="space-y-3"
              onSubmit={async (event) => {
                event.preventDefault();
                setError("");
                setBusy(true);
                try {
                  const result = await submit<{
                    startsAt: string;
                    meeting?: MeetingDetails;
                  }>("booking", {
                    token,
                    startsAt: slot,
                  });
                  setAvailability({
                    ...availability,
                    slots: [],
                    startsAt: result.startsAt,
                    meeting: result.meeting,
                  });
                } catch (error) {
                  setError(
                    error instanceof SyntaxError
                      ? "Booking is temporarily unavailable."
                      : (error as Error).message,
                  );
                  setSlot("");
                  void submit<Availability>("booking", { token })
                    .then(setAvailability)
                    .catch(() => undefined);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label className="block">
                Choose a time
                <select
                  value={slot}
                  onChange={(event) => setSlot(event.target.value)}
                  required
                  disabled={busy}
                >
                  <option value="">Select an appointment</option>
                  {availability.slots.map((time) => (
                    <option key={time} value={time}>
                      {formatSlot(time)}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-sm">
                Times shown in{" "}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}.
              </p>
              <button className="btn" disabled={busy || !slot}>
                {busy ? "Booking…" : "Confirm appointment"}
              </button>
            </form>
          ) : (
            <p>
              No appointments are available right now.{" "}
              <a href="/contact" className="underline">
                Contact us
              </a>{" "}
              to arrange a time.
            </p>
          ))}
        {availability?.qualificationSubmitted && availability.startsAt && (
          <p>Your pre-call answers have been saved.</p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
