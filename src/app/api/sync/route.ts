import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import type { FinanceState } from "@/lib/types";

export const dynamic = "force-dynamic";

type SyncDocument = {
  state: FinanceState;
  updatedAt: number;
};

const dataDirectory = path.join(process.cwd(), ".data");
const dataFile = path.join(dataDirectory, "finok-state.json");

export async function GET() {
  try {
    const document = JSON.parse(await fs.readFile(dataFile, "utf8")) as SyncDocument;
    return NextResponse.json(document, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return NextResponse.json(null, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ error: "Не удалось прочитать данные" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const document = await request.json() as SyncDocument;
    if (!document?.state || !Number.isFinite(document.updatedAt)) {
      return NextResponse.json({ error: "Некорректные данные" }, { status: 400 });
    }

    await fs.mkdir(dataDirectory, { recursive: true });
    await fs.writeFile(dataFile, JSON.stringify(document, null, 2), "utf8");
    return NextResponse.json({ ok: true, updatedAt: document.updatedAt });
  } catch {
    return NextResponse.json({ error: "Не удалось сохранить данные" }, { status: 500 });
  }
}
