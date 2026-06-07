import { NextResponse } from "next/server";
import { bestMedicineNameMatch, loadMedicineNames } from "../../../lib/medicineSearch";

export async function POST(request) {
  const { medicines } = await request.json();

  if (!Array.isArray(medicines)) {
    return NextResponse.json({ error: "Medicines array is required." }, { status: 400 });
  }

  const names = await loadMedicineNames();
  const normalizedMedicines = medicines.map((medicine) => {
    const match = bestMedicineNameMatch(names, `${medicine.name || ""} ${medicine.strength || ""}`);

    return {
      ...medicine,
      name: match || medicine.name,
      matchedName: match || "",
      matchStatus: match ? "matched" : "unmatched"
    };
  });

  return NextResponse.json({ medicines: normalizedMedicines });
}
