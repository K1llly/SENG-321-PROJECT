// Demo users for local development and the Sprint 3 MVP check (US-01).
// Run with: npx prisma db seed   (re-running is safe: existing users are left unchanged)
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "Password123!";

const users: { username: string; fullName: string; role: Role }[] = [
  { username: "manager_gokay", fullName: "Gökay Göktaş", role: "MANAGER" },
  { username: "teacher_ahmet", fullName: "Ahmet Yılmaz", role: "TEACHER" },
  { username: "student_ali", fullName: "Ali Kaya", role: "STUDENT" }
];

async function main(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  for (const user of users) {
    await prisma.user.upsert({
      where: { username: user.username },
      update: {},
      create: { ...user, passwordHash }
    });
  }
  console.log(`Seeded ${users.length} demo users (password: ${DEMO_PASSWORD}).`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
