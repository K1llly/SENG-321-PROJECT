import { PrismaClient } from "@prisma/client";
import { assertSafeDatabase, DATABASE_URL } from "./env";

async function withDatabase(action: (prisma: PrismaClient) => Promise<unknown>): Promise<void> {
  assertSafeDatabase();
  const prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
  try {
    await action(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

// Reads the table list from the database, so tables added later are cleared too.
export async function clearDatabase(): Promise<void> {
  await withDatabase(async (prisma) => {
    const tables = await prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
    const names = tables.map(({ tablename }) => `"${tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE ${names} CASCADE`);
  });
}

// Puts the app back to the state before the setup wizard was completed.
export async function removeOrganization(): Promise<void> {
  await withDatabase((prisma) => prisma.institutionPreset.deleteMany());
}
