import { NextResponse } from "next/server";
import { loadMedicineNames, searchMedicineNames } from "../../../lib/medicineSearch";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim().toLowerCase() || "";

  if (query.length < 2) {
    return NextResponse.json({ names: [] });
  }

  const names = await loadMedicineNames();
  return NextResponse.json({
    names: searchMedicineNames(names, query, 20)
  });
}
