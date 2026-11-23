import { randomBytes } from "node:crypto";
import { DEMO_ACCOUNTS } from "../src/constants/demoAccounts";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/utils/password";
import { toSlug } from "../src/utils/slug";
import { AREAS, EXTRA_OWNERS, fieldId, SPORTS, VENUES } from "./seedData";
import { seedHistory } from "./seedHistory";

// Safe to run any number of times: upsert creates missing rows and resets the
// demo accounts to their known password, name and role.
const seedDemoAccounts = async () => {
  for (const account of DEMO_ACCOUNTS) {
    const password = await hashPassword(account.password);
    const profile = { name: account.name, phone: account.phone };
    // The demo player stands in for an email signup; owners and admins are always invited.
    const signupMethod = account.role === "PLAYER" ? "EMAIL" : "INVITED";

    await prisma.user.upsert({
      where: { email: account.email },
      create: {
        email: account.email,
        password,
        role: account.role,
        signupMethod,
        profile: { create: profile },
      },
      update: {
        password,
        role: account.role,
        signupMethod,
        status: "ACTIVE",
        deletedAt: null,
        mustChangePassword: false,
        profile: { upsert: { create: profile, update: profile } },
      },
    });
    console.log(`Seeded ${account.role}: ${account.email}`);
  }
};

const seedCatalog = async () => {
  for (const name of AREAS) {
    await prisma.area.upsert({
      where: { slug: toSlug(name) },
      create: { name, slug: toSlug(name) },
      update: { name },
    });
  }
  for (const name of SPORTS) {
    await prisma.sport.upsert({
      where: { slug: toSlug(name) },
      create: { name, slug: toSlug(name) },
      update: { name },
    });
  }
  console.log(`Seeded ${AREAS.length} areas and ${SPORTS.length} sports`);
};

// Owners besides the demo one, so search shows several owners' venues.
const seedExtraOwners = async () => {
  for (const owner of EXTRA_OWNERS) {
    const profile = { name: owner.name, phone: owner.phone };
    await prisma.user.upsert({
      where: { email: owner.email },
      create: {
        email: owner.email,
        password: await hashPassword(randomBytes(24).toString("hex")),
        role: "OWNER",
        signupMethod: "INVITED",
        profile: { create: profile },
      },
      update: { profile: { update: profile } },
    });
  }
};

// Fixed venue and field ids: a second run updates the same rows, so bookings
// made against them later keep working.
const seedVenues = async () => {
  const areas = await prisma.area.findMany({
    select: { id: true, name: true },
  });
  const sports = await prisma.sport.findMany({
    select: { id: true, name: true },
  });
  const owners = await prisma.user.findMany({
    where: { role: "OWNER" },
    select: { id: true, email: true },
  });
  const idOf = (
    list: { id: string; name?: string; email?: string }[],
    key: string,
  ) => {
    const found = list.find((x) => x.name === key || x.email === key);
    if (!found) throw new Error(`Seed data refers to unknown "${key}"`);
    return found.id;
  };

  for (const [index, v] of VENUES.entries()) {
    const data = {
      ownerId: idOf(owners, v.ownerEmail),
      areaId: idOf(areas, v.area),
      name: v.name,
      description: v.description,
      address: v.address,
      mapUrl: v.mapUrl,
      photos: v.photos,
      facilities: v.facilities,
      rules: v.rules,
      openHour: v.openHour,
      closeHour: v.closeHour,
      status: v.status,
      rejectionReason: v.rejectionReason ?? null,
      minPrice: Math.min(...v.fields.map((f) => f.basePrice)),
      deletedAt: null,
    };
    await prisma.venue.upsert({
      where: { id: v.id },
      create: { id: v.id, ...data },
      update: data,
    });

    for (const [j, f] of v.fields.entries()) {
      const id = fieldId(index + 1, j + 1);
      const field = {
        venueId: v.id,
        sportId: idOf(sports, f.sport),
        name: f.name,
        basePrice: f.basePrice,
        peakPrice: f.peakPrice,
        deletedAt: null,
      };
      await prisma.field.upsert({
        where: { id },
        create: { id, ...field },
        update: field,
      });
    }
  }
  console.log(`Seeded ${VENUES.length} venues`);
};

// The single settings row. Only created here; an admin's later change to the
// rate is kept on re-seed.
const seedSettings = async () => {
  await prisma.setting.upsert({
    where: { id: 1 },
    create: { id: 1, commissionPercent: 10 },
    update: {},
  });
  console.log("Seeded settings (commission 10% unless changed)");
};

const main = async () => {
  await seedDemoAccounts();
  await seedSettings();
  await seedCatalog();
  await seedExtraOwners();
  await seedVenues();
  await seedHistory();
};

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
