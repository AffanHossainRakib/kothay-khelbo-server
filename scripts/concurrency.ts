// Double-booking test against the running API (start it with `pnpm dev`).
// Run: pnpm test:concurrency   (API_URL defaults to http://localhost:5000/api/v1)
//
// 1. Ten requests for the SAME hour at the same moment → exactly one 201, nine 409.
// 2. Two OVERLAPPING ranges at once (2 hours from H, and 1 hour at H+1) → exactly one 201.
// The database's unique index on (fieldId, date, hour) is what decides; the
// winning holds are released at the end so the hours are free again.

import { addDays, todayInDhaka } from "../src/utils/dhakaTime";

const API = process.env.API_URL ?? "http://localhost:5000/api/v1";
// Field A of the seeded Aftabnagar Arena (open 6 AM to 2 AM).
const FIELD = "f0000000-0000-4000-8000-000000000101";
const DATE = addDays(todayInDhaka(), 3);

type TResult = {
  status: number;
  body: { data?: { id: string }; message?: string };
};

const call = async (
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<TResult> => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};

const login = async () => {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email: "player@kothaykhelbo.demo",
      password: "Player@1234",
    }),
  });
  if (!res.ok)
    throw new Error(
      `Login failed (${res.status}). Is the API running and seeded?`,
    );
  return (await res.json()).data.accessToken as string;
};

// First evening hour H where H, H+1 and H+2 are all free.
const findFreeRun = async (token: string) => {
  const { body } = await call(
    "GET",
    `/fields/${FIELD}/slots?date=${DATE}`,
    token,
  );
  const slots = (
    body as unknown as { data: { slots: { hour: number; status: string }[] } }
  ).data.slots;
  const free = new Set(
    slots.filter((s) => s.status === "free").map((s) => s.hour),
  );
  for (let h = 18; h < 26; h++) {
    if (free.has(h) && free.has(h + 1) && free.has(h + 2)) return h;
  }
  throw new Error(
    `No 3 free hours in a row on ${DATE}; release some holds and retry.`,
  );
};

const count = (results: TResult[], status: number) =>
  results.filter((r) => r.status === status).length;

const main = async () => {
  const token = await login();
  const hour = await findFreeRun(token);
  const winners: string[] = [];
  let failed = false;

  console.log(`Field A, ${DATE}, starting at hour ${hour}\n`);

  // 1. Same hour, 10 times at once.
  const same = await Promise.all(
    Array.from({ length: 10 }, () =>
      call("POST", "/bookings", token, {
        fieldId: FIELD,
        date: DATE,
        startHour: hour,
        hours: 1,
      }),
    ),
  );
  const ok1 = count(same, 201) === 1 && count(same, 409) === 9;
  console.log(
    `Same hour x10:  ${count(same, 201)} created, ${count(same, 409)} refused (409)  ${ok1 ? "PASS" : "FAIL"}`,
  );
  failed ||= !ok1;
  winners.push(
    ...same.filter((r) => r.status === 201).map((r) => r.body.data!.id),
  );

  // 2. Overlapping ranges: [H+1, H+2] (2 hours) vs [H+2] (1 hour), both at once.
  const overlap = await Promise.all([
    call("POST", "/bookings", token, {
      fieldId: FIELD,
      date: DATE,
      startHour: hour + 1,
      hours: 2,
    }),
    call("POST", "/bookings", token, {
      fieldId: FIELD,
      date: DATE,
      startHour: hour + 2,
      hours: 1,
    }),
  ]);
  const ok2 = count(overlap, 201) === 1 && count(overlap, 409) === 1;
  console.log(
    `Overlapping:    ${count(overlap, 201)} created, ${count(overlap, 409)} refused (409)  ${ok2 ? "PASS" : "FAIL"}`,
  );
  failed ||= !ok2;
  winners.push(
    ...overlap.filter((r) => r.status === 201).map((r) => r.body.data!.id),
  );

  const other = [...same, ...overlap].filter(
    (r) => r.status !== 201 && r.status !== 409,
  );
  if (other.length) {
    console.log(
      "Unexpected replies:",
      other.map((r) => `${r.status} ${r.body.message}`),
    );
    failed = true;
  }

  // Give the hours back.
  await Promise.all(
    winners.map((id) => call("PATCH", `/bookings/${id}/release`, token)),
  );
  console.log(`\nReleased ${winners.length} test hold(s).`);
  process.exit(failed ? 1 : 0);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
