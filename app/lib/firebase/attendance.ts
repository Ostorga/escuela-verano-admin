import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./config";
import type { AttendanceDocument, AttendanceRecord } from "../../types/attendance";
import type { AgeGroupKey } from "../age-groups";

const attendanceCollection = collection(db, "attendance");

export async function deleteAttendance(id: string) {
  await deleteDoc(doc(db, "attendance", id));
}

export function subscribeAttendance(
  onUpdate: (entries: AttendanceDocument[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    attendanceCollection,
    (snapshot) => {
      const entries = snapshot.docs.map((document) => {
        const data = document.data();
        return {
          ...data,
          id: document.id,
        } as AttendanceDocument;
      });
      onUpdate(entries);
    },
    onError
  );
}

export async function saveAttendance(input: {
  date: string;
  groupKey: AgeGroupKey;
  groupName: string;
  records: AttendanceRecord[];
  takenBy: string;
}) {
  const documentId = `${input.date}_${input.groupKey}`;
  const attendanceRef = doc(db, "attendance", documentId);

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(attendanceRef);
    const existing = snapshot.exists()
      ? snapshot.data() as AttendanceDocument
      : undefined;
    const recordsByStudentId = new Map<string, AttendanceRecord>();

    existing?.records.forEach((record) => recordsByStudentId.set(record.studentId, record));
    input.records.forEach((record) => recordsByStudentId.set(record.studentId, record));

    const records = Array.from(recordsByStudentId.values());
    const totalPresent = records.filter(({ present }) => present).length;

    transaction.set(attendanceRef, {
      date: input.date,
      groupKey: input.groupKey,
      groupName: input.groupName,
      records,
      totalPresent,
      totalAbsent: records.length - totalPresent,
      takenBy: input.takenBy,
      createdAt: existing?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}
