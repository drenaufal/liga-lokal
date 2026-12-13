export const AGE_CATEGORY_TOLERANCE_YEARS = 2;

export function minimumCategoryBirthYear(birthYearFrom: number | null): number | null {
  return birthYearFrom === null ? null : birthYearFrom - AGE_CATEGORY_TOLERANCE_YEARS;
}

export function unmetCategoryBirthYear(birthYear: number | null, birthYearFrom: number | null): number | null {
  const minimum = minimumCategoryBirthYear(birthYearFrom);
  return birthYear !== null && minimum !== null && birthYear < minimum ? minimum : null;
}

export function suggestAgeCategory<T extends { birthYearFrom: number | null }>(categories: T[], birthYear: number): T | undefined {
  return categories
    .filter((category) => category.birthYearFrom !== null && birthYear >= category.birthYearFrom)
    .sort((a, b) => (b.birthYearFrom ?? 0) - (a.birthYearFrom ?? 0))[0];
}

export function playerBirthYear(dob: string): number | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(dob) ? Number(dob.slice(0, 4)) : null;
}
