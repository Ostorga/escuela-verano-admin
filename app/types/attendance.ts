import type { Timestamp } from "firebase/firestore";
import type { AgeGroupKey } from "../lib/age-groups";

export type AttendanceRecord = {
  studentId: string;
  childName: string;
  present: boolean;
};

export type AttendanceDocument = {
  id: string;
  date: string;
  groupKey: AgeGroupKey;
  groupName: string;
  records: AttendanceRecord[];
  totalPresent: number;
  totalAbsent: number;
  takenBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};
