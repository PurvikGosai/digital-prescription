import { readFile } from "node:fs/promises";
import path from "node:path";

let medicineNames;

export async function loadMedicineNames() {
  if (!medicineNames) {
    const filePath = path.join(process.cwd(), "data", "medicineNames.json");
    medicineNames = JSON.parse(await readFile(filePath, "utf8"));
  }

  return medicineNames;
}

export function normalizeMedicineQuery(value) {
  return value
    .toLowerCase()
    .replace(/\b(tab|tablet|cap|capsule|syrup|inj|injection|oral|suspension)\b/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function searchMedicineNames(names, query, limit = 20) {
  const normalizedQuery = normalizeMedicineQuery(query);

  if (normalizedQuery.length < 2) {
    return [];
  }

  const startsWith = [];
  const includes = [];

  for (const name of names) {
    const normalized = normalizeMedicineQuery(name);
    if (normalized.startsWith(normalizedQuery)) {
      startsWith.push(name);
    } else if (includes.length < limit && normalized.includes(normalizedQuery)) {
      includes.push(name);
    }

    if (startsWith.length >= limit && includes.length >= limit) {
      break;
    }
  }

  return [...startsWith.slice(0, limit), ...includes.slice(0, Math.ceil(limit / 2))].slice(0, limit);
}

export function bestMedicineNameMatch(names, query) {
  const matches = searchMedicineNames(names, query, 10);
  if (!matches.length) {
    return "";
  }

  const normalizedQuery = normalizeMedicineQuery(query);
  const queryTokens = new Set(normalizedQuery.split(/\s+/).filter(Boolean));
  const queryNumbers = query.match(/\d+(?:\.\d+)?/g) || [];

  return matches
    .map((name) => {
      const normalized = normalizeMedicineQuery(name);
      const nameTokens = normalized.split(/\s+/).filter(Boolean);
      const overlap = nameTokens.filter((token) => queryTokens.has(token)).length;
      const prefixBonus = normalized.startsWith(normalizedQuery) ? 4 : 0;
      const strengthBonus = queryNumbers.filter((number) => name.toLowerCase().includes(number.toLowerCase())).length * 6;
      const lengthPenalty = Math.max(0, nameTokens.length - queryTokens.size) * 0.15;

      return {
        name,
        score: overlap + prefixBonus + strengthBonus - lengthPenalty
      };
    })
    .sort((a, b) => b.score - a.score)[0].name;
}
