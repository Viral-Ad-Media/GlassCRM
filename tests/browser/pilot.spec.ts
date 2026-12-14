import { test, expect } from "@playwright/test";

test("public login and demo work when the API is unavailable", async ({
  page,
}) => {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Sign in" })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  await page.getByRole("link", { name: "View demo" }).click();
  await expect(
    page.getByRole("heading", { name: "Sample workspace" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Leads" }).click();
  await expect(
    page.getByRole("heading", { name: "Amina Bello" }),
  ).toBeVisible();
});

test("onboarding, CSV deduplication, a follow-up and closing a qualified lead", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByLabel("Workspace name", { exact: true })
    .fill("Pilot workspace");
  await page.getByRole("button", { name: "Save workspace name" }).click();
  await expect(
    page.getByRole("button", { name: "Save workspace name" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Import a CSV" }).click();
  await page.getByLabel("CSV file").setInputFiles({
    name: "pilot.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Organization,Full Name,Email Address,Lead Status,Deal Value\nPilot Co,Pilot Lead,pilot@example.com,Qualified,1200\nPilot Co,Duplicate,PILOT@example.com,Qualified,1200",
    ),
  });
  await expect(page.getByText("1 ready · 1 skipped")).toBeVisible();
  await expect(
    page.getByText("Pilot Lead · Pilot Co · Qualified"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Import 1 leads" }).click();
  await page.getByRole("link", { name: "View leads" }).click();
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Pilot Lead" })
      .getByText("CSV import", { exact: true }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Pilot Lead" }).click();
  const leadId = page.url().split("/").at(-1);
  await page.getByLabel("Activity type").selectOption("task");
  await page.getByLabel("Details").fill("Call the buyer");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByText("Call the buyer")).toBeVisible();
  await page.getByRole("link", { name: "Follow-ups", exact: true }).click();
  await expect(page.getByText("Call the buyer")).toBeVisible();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await expect(page.getByText("Call the buyer")).toHaveCount(0);
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByRole("link", { name: "Pilot Lead" }).click();
  await expect(page.getByText(/Completed/)).toBeVisible();
  await page.getByRole("button", { name: "Create deal" }).click();
  const editor = page.getByRole("dialog");
  await editor.getByLabel("Expected close date").fill("2030-12-12");
  await editor.getByRole("button", { name: "Save" }).click();
  await page
    .getByRole("region", { name: "Linked deals" })
    .getByRole("link", { name: "Pilot Co opportunity" })
    .click();
  const dealId = page.url().split("/").at(-1);
  await expect(page.getByText("Created in Qualified")).toBeVisible();
  await expect(page.getByText("Expected close date: 2030-12-12")).toBeVisible();
  await page.getByRole("button", { name: "Edit deal" }).click();
  await editor
    .getByRole("combobox", { name: "Stage", exact: true })
    .selectOption("lost");
  await editor.getByLabel("Loss reason", { exact: true }).fill("Timing");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Loss reason: Timing")).toBeVisible();
  await page.getByRole("button", { name: "Edit deal" }).click();
  await editor
    .getByRole("combobox", { name: "Stage", exact: true })
    .selectOption("won");
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Moved to Won")).toBeVisible();
  await expect(page.getByText(/^Closed:/)).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByText("1 won · 0 lost")).toBeVisible();
  const headers = { origin: new URL(page.url()).origin };
  expect(
    (await page.request.delete(`/api/deals/${dealId}`, { headers })).ok(),
  ).toBeTruthy();
  expect(
    (await page.request.delete(`/api/leads/${leadId}`, { headers })).ok(),
  ).toBeTruthy();
});

test("a manually added lead becomes a won deal after follow-ups on the lead and pipeline", async ({
  page,
}) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "New lead", exact: true }).click();

  const editor = page.getByRole("dialog");
  await editor.getByLabel("Name", { exact: true }).fill("Manual Lead");
  await editor.getByLabel("Company", { exact: true }).fill("Manual Co");
  await editor
    .getByLabel("Email", { exact: true })
    .fill("manual-lead@example.com");
  await editor
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Qualified");
  await editor.getByLabel("Value (USD)").fill("2400");
  await editor.getByRole("button", { name: "Save" }).click();
  const manualRow = page.getByRole("row").filter({ hasText: "Manual Lead" });
  await expect(
    manualRow.getByText("Manually added", { exact: true }),
  ).toBeVisible();
  await manualRow.getByRole("checkbox").check();
  await page.getByLabel("Tag for selected leads").fill("Fitness");
  await page.getByRole("button", { name: "Add tag", exact: true }).click();
  await expect(manualRow.getByText("Fitness", { exact: true })).toBeVisible();
  await page.getByLabel("Filter by tag").selectOption("fitness");
  await expect(manualRow).toBeVisible();
  await page.getByRole("link", { name: "Manage tags" }).click();
  await expect(page.getByRole("link", { name: "Fitness 1" })).toBeVisible();
  await page.getByLabel("Tag name").fill("Winter campaign");
  await page.getByRole("button", { name: "Create tag" }).click();
  const membership = page.getByRole("region", { name: "Winter campaign" });
  await expect(membership.getByText("0 leads assigned")).toBeVisible();
  await membership
    .getByRole("checkbox", { name: /Select Manual Lead/ })
    .check();
  await membership.getByRole("button", { name: "Add selected leads" }).click();
  await expect(membership.getByText("1 lead assigned")).toBeVisible();
  await membership.getByRole("link", { name: "View in Leads" }).click();
  await expect(page.getByLabel("Filter by tag")).toHaveValue("winter campaign");
  await expect(
    manualRow.getByText("Winter campaign", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Manage tags" }).click();
  await page.getByRole("link", { name: "Winter campaign 1" }).click();
  await membership.getByRole("button", { name: "Assigned leads" }).click();
  await membership
    .getByRole("checkbox", { name: /Select Manual Lead/ })
    .check();
  await membership
    .getByRole("button", { name: "Remove selected leads" })
    .click();
  await expect(membership.getByText("0 leads assigned")).toBeVisible();
  await page.reload();
  await expect(membership.getByText("0 leads assigned")).toBeVisible();
  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByRole("link", { name: "Manual Lead", exact: true }).click();
  const leadId = page.url().split("/").at(-1);

  await page.getByLabel("Activity type").selectOption("task");
  await page.getByLabel("Details").fill("Confirm buyer availability");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByText("Confirm buyer availability")).toBeVisible();
  await page.getByRole("button", { name: "Mark complete" }).click();
  await expect(page.getByText(/Due .* · Completed/)).toBeVisible();

  await page.getByRole("button", { name: "Create deal" }).click();
  const lead = editor.getByRole("combobox", { name: "Lead", exact: true });
  await expect(lead).toBeDisabled();
  await expect(lead).toHaveValue(leadId!);
  await editor.getByRole("button", { name: "Save" }).click();
  const dealLink = page
    .getByRole("region", { name: "Linked deals" })
    .getByRole("link", { name: "Manual Co opportunity" });
  await expect(dealLink).toBeVisible();
  const dealId = (await dealLink.getAttribute("href"))?.split("/").at(-1);

  await page.getByRole("link", { name: "Pipeline", exact: true }).click();
  await page.getByRole("button", { name: "No follow-up (1)" }).click();
  await page
    .getByRole("button", { name: "Add follow-up for Manual Co opportunity" })
    .click();
  await page.getByLabel("Due date", { exact: true }).fill("2000-01-01");
  await page
    .getByLabel("Details", { exact: true })
    .fill("Send the final proposal");
  await page.getByRole("button", { name: "Schedule follow-up" }).click();
  await page.getByRole("button", { name: "Overdue (1)" }).click();
  await expect(page.getByText("Send the final proposal")).toBeVisible();
  await page
    .getByRole("button", {
      name: "Complete follow-up for Manual Co opportunity",
    })
    .click();
  await expect(page.getByRole("button", { name: "Overdue (0)" })).toBeVisible();
  await page.getByRole("button", { name: "All deals (1)" }).click();
  await page.getByLabel("Stage for Manual Co opportunity").selectOption("won");
  await expect(
    page
      .getByRole("region", { name: "Won deals" })
      .getByRole("link", { name: "Manual Co opportunity" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(page.getByText("1 won · 0 lost")).toBeVisible();
  await expect(page.getByText("$2,400.00 won")).toBeVisible();

  await page.getByRole("link", { name: "Leads", exact: true }).click();
  await page.getByRole("link", { name: "Manual Lead", exact: true }).click();
  await page.getByLabel("Filter activity").selectOption("task");
  await expect(page.getByText("Confirm buyer availability")).toBeVisible();
  await expect(page.getByText("Send the final proposal")).toBeVisible();
  await page.getByLabel("Filter activity").selectOption("stage");
  await expect(page.getByText("Moved to Won")).toBeVisible();
  const headers = { origin: new URL(page.url()).origin };
  expect(
    (await page.request.delete(`/api/deals/${dealId}`, { headers })).ok(),
  ).toBeTruthy();
  expect(
    (await page.request.delete(`/api/leads/${leadId}`, { headers })).ok(),
  ).toBeTruthy();
});

test("a prospect submits the public inquiry and uses a private link to book", async ({
  page,
}) => {
  const bookingToken = "sample-booking-link";
  const time = "2030-12-12T11:00:00.000Z";
  let qualified = false;
  await page.route("**/api/public/inquiries", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({
      email: "prospect@example.com",
      phone: "+2348031234567",
      phoneCountry: "NG",
      source: "facebook-ads",
      message: "I would like an introduction.",
    });
    await route.fulfill({ status: 202, json: { ok: true } });
  });
  await page.goto("/inquire?source=facebook-ads");
  await page.getByLabel("Full name").fill("Example Prospect");
  await page.getByLabel("Company", { exact: true }).fill("Example Studio");
  await page.getByLabel("Email", { exact: true }).fill("prospect@example.com");
  await page
    .getByRole("combobox", { name: "Phone country" })
    .selectOption("NG");
  await page.getByLabel("Phone number", { exact: true }).fill("08031234567");
  await page
    .getByLabel("What are you looking for?")
    .fill("I would like an introduction.");
  await page.getByRole("button", { name: "Send inquiry" }).click();
  await expect(page.getByRole("status")).toContainText("private booking link");

  await page.route("**/api/public/booking/qualification", async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      token: bookingToken,
      answers: {
        needs: "A landing page",
        budget: "USD 2,000",
        timeline: "This month",
      },
    });
    qualified = true;
    await route.fulfill({ json: { ok: true } });
  });
  await page.route("**/api/public/booking", async (route) => {
    const request = route.request().postDataJSON();
    expect(request.token).toBe(bookingToken);
    if (request.startsAt) {
      expect(request.startsAt).toBe(time);
      await route.fulfill({
        json: {
          startsAt: time,
          meeting: {
            method: "video",
            url: "https://meet.example.com/introduction",
          },
        },
      });
    } else {
      await route.fulfill({
        json: {
          slots: [time],
          startsAt: null,
          qualificationSubmitted: qualified,
          qualificationOpen: true,
        },
      });
    }
  });
  await page.goto(`/book#${bookingToken}`);
  await expect(
    page.getByRole("heading", { name: "A few details before we talk" }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Choose a time" }),
  ).toHaveCount(0);
  await page.getByLabel("What do you need help with?").fill("A landing page");
  await page
    .getByLabel("What budget range are you comfortable with?")
    .fill("USD 2,000");
  await page
    .getByLabel("When do you want to start or launch?")
    .fill("This month");
  await page.getByRole("button", { name: "Save answers" }).click();
  await page
    .getByRole("combobox", { name: "Choose a time" })
    .selectOption(time);
  await page.getByRole("button", { name: "Confirm appointment" }).click();
  await expect(page.getByRole("status")).toContainText("Booked for");
  await expect(
    page.getByRole("link", { name: "Join meeting" }),
  ).toHaveAttribute("href", "https://meet.example.com/introduction");
});

test("notifications match pre-call answers to the right lead even when names are identical", async ({
  page,
}) => {
  let answersReady = false;
  const timestamp = "2026-01-05T09:30:00.000Z";
  const meetingTime = "2030-01-10T13:30:00.000Z";
  const leads = [
    {
      id: "lead-alpha",
      name: "Alex Morgan",
      company: "North Studio",
      email: "alex@north.example",
      origin: "manual",
      value: 1000,
      status: "New",
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    {
      id: "lead-beta",
      name: "Alex Morgan",
      company: "South Studio",
      email: "alex@south.example",
      origin: "inquiry",
      source: "facebook-ads",
      value: 2000,
      status: "New",
      createdAt: timestamp,
      updatedAt: timestamp,
    },
  ];
  await page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const snapshot = await response.json();
    await route.fulfill({
      response,
      json: {
        ...snapshot,
        leads,
        deals: [
          {
            id: "deal-south",
            leadId: "lead-beta",
            title: "South introduction",
            createdAt: timestamp,
            updatedAt: timestamp,
            value: 2000,
            stageId: "new",
            probability: 20,
          },
        ],
        appointments: [
          { leadId: "lead-beta", dealId: "deal-south", startsAt: meetingTime },
        ],
        activities: answersReady
          ? leads.map((lead, index) => ({
              id: `activity-${index}`,
              leadId: lead.id,
              kind: "qualification",
              createdAt: timestamp,
              text: "Prospect answered the pre-call questions",
              qualification: {
                needs: index ? "Booking automation" : "A new website",
                budget: index ? "USD 2,000" : "USD 1,000",
                timeline: "Four weeks",
              },
            }))
          : [],
      },
    });
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("browser@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("browser-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const initialActivity = page.getByRole("region", {
    name: "Activity",
    exact: true,
  });
  await expect(
    initialActivity.getByRole("link", { name: "Open activity" }),
  ).toBeVisible();
  const sources = page.getByRole("region", { name: "Lead sources" });
  await expect(
    sources.getByRole("link", { name: "Manually added 1" }),
  ).toBeVisible();
  await expect(
    sources.getByRole("link", { name: "Website inquiry 1" }),
  ).toBeVisible();
  await sources.getByRole("link", { name: "facebook-ads · 1" }).click();
  await expect(page).toHaveURL(/#\/leads\?campaign=facebook-ads$/);
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "South Studio" })
      .getByText("Campaign: facebook-ads"),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "North Studio" }),
  ).toHaveCount(0);

  await page
    .getByRole("banner")
    .getByRole("link", { name: "Activity", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Notifications", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pre-call answers 0" }).click();
  await expect(page.getByText(/No pre-call answers yet/)).toBeVisible();
  answersReady = true;
  await page.getByRole("button", { name: "Refresh activity" }).click();
  await expect(
    page.getByRole("link", { name: "Alex Morgan", exact: true }),
  ).toHaveCount(2);
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  const dashboardAlert = page.getByRole("region", {
    name: "Pre-call answers received",
  });
  await expect(
    dashboardAlert.getByText("alex@north.example", { exact: true }),
  ).toBeVisible();
  await expect(dashboardAlert.getByText("No meeting booked yet")).toBeVisible();
  const upcoming = page.getByRole("region", { name: "Upcoming meetings" });
  await expect(
    upcoming.locator(`time[datetime="${meetingTime}"]`),
  ).toBeVisible();
  await upcoming.getByRole("link", { name: "View schedule" }).click();
  await expect(
    page
      .getByRole("region", { name: "Upcoming", exact: true })
      .locator(`time[datetime="${meetingTime}"]`),
  ).toBeVisible();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await dashboardAlert
    .getByRole("link", { name: "Review pre-call answers" })
    .click();
  await expect(page).toHaveURL(/#\/notifications\?type=qualification$/);
  await expect(
    page.getByRole("button", { name: "Pre-call answers 2" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("searchbox", { name: "Search notifications by lead" })
    .fill("alex@south.example");
  await expect(
    page.getByText("Booking automation", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("A new website", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Meeting booked", { exact: true })).toBeVisible();
  await expect(page.locator(`time[datetime="${meetingTime}"]`)).toBeVisible();
  const bookedDeal = page.getByRole("link", { name: "Open booked deal" });
  await expect(bookedDeal).toHaveAttribute("href", "#/pipeline/deal-south");
  await expect(page.getByText("No meeting booked yet")).toHaveCount(0);
  await expect(
    page.getByText("alex@south.example", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Alex Morgan", exact: true }).click();
  await expect(page).toHaveURL(/#\/leads\/lead-beta$/);
  const answers = page.getByRole("region", { name: "Pre-call answers" });
  await expect(answers.getByText("USD 2,000", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "South introduction" }).click();
  await expect(page).toHaveURL(/#\/pipeline\/deal-south$/);
  await expect(
    answers.getByText("Booking automation", { exact: true }),
  ).toBeVisible();
});
