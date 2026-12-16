import type { Student } from "../types/student";

export const AGE_GROUPS = [
  { key: "primera-infancia", name: "Primera infancia", range: "1-3 años", min: 1, max: 3 },
  { key: "pequenos", name: "Pequeños", range: "4-6 años", min: 4, max: 6 },
  { key: "medianos", name: "Medianos", range: "7-10 años", min: 7, max: 10 },
  { key: "grandes", name: "Grandes", range: "11-13 años", min: 11, max: 13 },
  { key: "preadolescentes", name: "Pre adolescentes", range: "14-16 años", min: 14, max: 16 },
] as const;

export type AgeGroupKey = (typeof AGE_GROUPS)[number]["key"];
export type AgeGroup = (typeof AGE_GROUPS)[number];

export function getStudentsByAgeGroup(students: Student[], groupKey: AgeGroupKey) {
  const group = AGE_GROUPS.find(({ key }) => key === groupKey);
  if (!group) return [];
  return students.filter((student) => student.age >= group.min && student.age <= group.max);
}

export function getAgeGroupCounts(students: Student[]) {
  return AGE_GROUPS.map(({ key, name, range }) => ({
    name,
    range,
    count: getStudentsByAgeGroup(students, key).length,
  }));
}
