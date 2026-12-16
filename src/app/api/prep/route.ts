import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { CreatePrepSchema } from "@/lib/validation";

const COLORS = ["violet", "coral", "sky", "mint", "amber"];

export const POST = handler(async (req: Request) => {
  const user = await requireApiUser();
  const body = await readJson(req, CreatePrepSchema);
  const db = await getDb();
  const [space] = await db
    .insert(schema.prepSpaces)
    .values({
      userId: user.id,
      title: body.title,
      goalType: body.goalType,
      context: body.context ?? {},
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    })
    .returning();
  return Response.json({ id: space.id }, { status: 201 });
});
