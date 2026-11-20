import type { Role } from "../generated/prisma/enums";

// Public on purpose: these go in the assignment submission and power the
// frontend's one-click demo login. Created only by `pnpm db:seed`.
export const DEMO_ACCOUNTS: {
  email: string;
  password: string;
  name: string;
  phone: string;
  role: Role;
}[] = [
  {
    email: "player@kothaykhelbo.demo",
    password: "Player@1234",
    name: "Demo Player",
    phone: "01711000001",
    role: "PLAYER",
  },
  {
    email: "owner@kothaykhelbo.demo",
    password: "Owner@1234",
    name: "Demo Owner",
    phone: "01711000002",
    role: "OWNER",
  },
  {
    email: "admin@kothaykhelbo.demo",
    password: "Admin@1234",
    name: "Demo Admin",
    phone: "01711000003",
    role: "ADMIN",
  },
];
