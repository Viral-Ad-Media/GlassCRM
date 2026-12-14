import { useState } from "react";
import type { MeetingSetting } from "../shared";

export function meetingFormValue(form: FormData) {
  const method = form.get("meetingMethod");
  if (method === "video") return { method, url: form.get("meetingUrl") };
  if (method === "in-person")
    return { method, address: form.get("meetingAddress") };
  return { method: "phone" };
}

export function MeetingFields({ initial }: { initial: MeetingSetting }) {
  const [method, setMethod] = useState(initial.method);
  return (
    <>
      <label className="block">
        Meeting location
        <select
          name="meetingMethod"
          value={method}
          onChange={(event) =>
            setMethod(event.target.value as MeetingSetting["method"])
          }
        >
          <option value="phone">Phone call</option>
          <option value="video">Video call</option>
          <option value="in-person">In person</option>
        </select>
      </label>
      {method === "video" && (
        <label className="block">
          Video meeting link
          <input
            type="url"
            name="meetingUrl"
            required
            maxLength={500}
            placeholder="https://…"
            defaultValue={initial.method === "video" ? initial.url : ""}
          />
        </label>
      )}
      {method === "in-person" && (
        <label className="block">
          Meeting address
          <input
            name="meetingAddress"
            required
            maxLength={300}
            defaultValue={initial.method === "in-person" ? initial.address : ""}
          />
        </label>
      )}
    </>
  );
}
