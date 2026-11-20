import { DEMO_ACCOUNTS } from "../src/constants/demoAccounts";
import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/utils/password";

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

const main = async () => {
  await seedDemoAccounts();
};

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
