"use client";

import { useEffect, useMemo, useState } from "react";
import { FirebaseError } from "firebase/app";
import { ArrowLeft, CalendarDays, Check, CheckSquare, Download, FileText, LoaderCircle, Pencil, Plus, Trash2, Users } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { useAuth } from "./auth-provider";
import DropdownSelect from "./dropdown-select";
import { AGE_GROUPS, getStudentsByAgeGroup, type AgeGroupKey } from "../lib/age-groups";
import { deleteAttendance, saveAttendance, subscribeAttendance } from "../lib/firebase/attendance";
import type { AttendanceDocument, AttendanceRecord } from "../types/attendance";
import type { Student } from "../types/student";

type AttendanceManagerProps = {
  students: Student[];
  studentsReady: boolean;
  studentsError: string | null;
};

type Screen = "history" | "groups" | "form" | "detail";

const cardClass = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[0_4px_14px_rgba(102,64,44,0.10)]";
const buttonClass = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--secondary)] transition hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-60";

function getElSalvadorDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/El_Salvador",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = new Map(parts.map(({ type, value }) => [type, value]));
  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function buildDraftRecords(
  students: Student[],
  groupKey: AgeGroupKey,
  entry: AttendanceDocument | undefined
) {
  const groupStudents = getStudentsByAgeGroup(students, groupKey)
    .sort((a, b) => a.childName.localeCompare(b.childName, "es", { sensitivity: "base" }));
  const previousById = new Map(entry?.records.map((record) => [record.studentId, record]) ?? []);
  const currentIds = new Set(groupStudents.map(({ id }) => id));
  const currentRecords = groupStudents.map((student) => ({
    studentId: student.id,
    childName: student.childName,
    present: previousById.get(student.id)?.present ?? false,
  }));
  const preservedRecords = (entry?.records ?? []).filter(({ studentId }) => !currentIds.has(studentId));
  return [...currentRecords, ...preservedRecords];
}

function downloadAttendancePdf(entries: AttendanceDocument[], filename: string) {
  const pdf = new jsPDF();
  entries.forEach((entry, index) => {
    if (index > 0) pdf.addPage();
    pdf.setFontSize(18);
    pdf.text("Registro de asistencia", 14, 18);
    pdf.setFontSize(12);
    pdf.text(`Grupo: ${entry.groupName}`, 14, 28);
    pdf.text(`Fecha: ${entry.date}`, 14, 36);
    autoTable(pdf, {
      startY: 44,
      head: [["N.º", "Nombre", "Asistencia"]],
      body: entry.records
        .slice()
        .sort((a, b) => a.childName.localeCompare(b.childName, "es", { sensitivity: "base" }))
        .map((record, rowIndex) => [
          String(rowIndex + 1),
          record.childName,
          record.present ? "Sí" : "No",
        ]),
      styles: { font: "helvetica", fontSize: 10 },
      headStyles: { fillColor: [102, 64, 44] },
    });
    const finalY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 50;
    pdf.setFontSize(11);
    pdf.text(`Presentes: ${entry.totalPresent}    Ausentes: ${entry.totalAbsent}`, 14, finalY + 10);
  });
  pdf.save(filename);
}

export default function AttendanceManager({
  students,
  studentsReady,
  studentsError,
}: AttendanceManagerProps) {
  const { user } = useAuth();
  const [entries, setEntries] = useState<AttendanceDocument[]>([]);
  const [attendanceReady, setAttendanceReady] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>("history");
  const [selectedGroup, setSelectedGroup] = useState<AgeGroupKey | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<AttendanceDocument | null>(null);
  const [date, setDate] = useState(getElSalvadorDate);
  const [draftRecords, setDraftRecords] = useState<AttendanceRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showPdfOptions, setShowPdfOptions] = useState(false);
  const [pdfDate, setPdfDate] = useState("");
  const [pdfGroup, setPdfGroup] = useState<AgeGroupKey | "all">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeAttendance(
      (items) => {
        setEntries(items);
        setAttendanceReady(true);
        setAttendanceError(null);
      },
      (error) => {
        console.error("Error al cargar asistencias:", error);
        setAttendanceError("No se pudo cargar el historial de asistencia.");
        setAttendanceReady(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const entryById = useMemo(
    () => new Map(entries.map((entry) => [entry.id, entry])),
    [entries]
  );
  const orderedEntries = useMemo(() => entries
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date)
      || AGE_GROUPS.findIndex(({ key }) => key === a.groupKey)
        - AGE_GROUPS.findIndex(({ key }) => key === b.groupKey)),
  [entries]);
  const entriesByDate = useMemo(() => {
    const groups = new Map<string, AttendanceDocument[]>();
    orderedEntries.forEach((entry) => {
      const dayEntries = groups.get(entry.date) ?? [];
      dayEntries.push(entry);
      groups.set(entry.date, dayEntries);
    });
    return Array.from(groups.entries());
  }, [orderedEntries]);
  const selectedPdfDate = entriesByDate.some(([day]) => day === pdfDate)
    ? pdfDate
    : entriesByDate[0]?.[0] ?? "";
  const pdfDayEntries = entriesByDate.find(([day]) => day === selectedPdfDate)?.[1] ?? [];
  const pdfEntries = pdfGroup === "all"
    ? pdfDayEntries
    : pdfDayEntries.filter((entry) => entry.groupKey === pdfGroup);
  const presentCount = draftRecords.filter(({ present }) => present).length;
  const absentCount = draftRecords.length - presentCount;
  const activeGroup = AGE_GROUPS.find(({ key }) => key === selectedGroup);
  const existingEntry = selectedGroup ? entryById.get(`${date}_${selectedGroup}`) : undefined;
  const groupStudents = selectedGroup
    ? getStudentsByAgeGroup(students, selectedGroup)
      .slice()
      .sort((a, b) => a.childName.localeCompare(b.childName, "es", { sensitivity: "base" }))
    : [];
  const displayedRecords = screen === "detail" && selectedEntry ? selectedEntry.records : draftRecords;
  const displayedPresent = displayedRecords.filter(({ present }) => present).length;
  const displayedAbsent = displayedRecords.length - displayedPresent;

  function openEditor(groupKey: AgeGroupKey, selectedDate = getElSalvadorDate()) {
    setSelectedGroup(groupKey);
    setSelectedEntry(null);
    setDate(selectedDate);
    setDraftRecords(buildDraftRecords(
      students,
      groupKey,
      entryById.get(`${selectedDate}_${groupKey}`)
    ));
    setSaveError(null);
    setSuccessMessage(null);
    setScreen("form");
  }

  function changeDate(nextDate: string) {
    setDate(nextDate);
    if (selectedGroup) {
      setDraftRecords(buildDraftRecords(
        students,
        selectedGroup,
        entryById.get(`${nextDate}_${selectedGroup}`)
      ));
    }
    setSaveError(null);
  }

  function updateStudentAttendance(studentId: string, present: boolean) {
    setDraftRecords((records) => records.map((record) =>
      record.studentId === studentId ? { ...record, present } : record
    ));
  }

  function markAllPresent() {
    const activeIds = new Set(groupStudents.map(({ id }) => id));
    setDraftRecords((records) => records.map((record) =>
      activeIds.has(record.studentId) ? { ...record, present: true } : record
    ));
  }

  async function handleDelete(entry: AttendanceDocument) {
    if (deletingId) return;
    setDeletingId(entry.id);
    setDeleteError(null);
    try {
      await deleteAttendance(entry.id);
      setConfirmDeleteId(null);
      setSuccessMessage(`Se eliminó la asistencia de ${entry.groupName} del ${entry.date}.`);
    } catch (error) {
      console.error("Error al eliminar asistencia:", error);
      if (error instanceof FirebaseError && error.code === "permission-denied") {
        setDeleteError("Firestore rechazó la eliminación (permission-denied). Revisa las reglas de la colección attendance para permitir borrar asistencias.");
      } else if (error instanceof FirebaseError) {
        setDeleteError(`No se pudo eliminar la asistencia (${error.code}): ${error.message}`);
      } else {
        setDeleteError("No se pudo eliminar la asistencia por un error inesperado. Revisa la consola e inténtalo de nuevo.");
      }
    } finally {
      setDeletingId(null);
    }
  }

  function downloadSelectedPdf() {
    if (pdfEntries.length === 0 || !selectedPdfDate) return;
    const filename = pdfGroup === "all"
      ? `asistencia_todos_${selectedPdfDate}.pdf`
      : `asistencia_${pdfGroup}_${selectedPdfDate}.pdf`;
    downloadAttendancePdf(pdfEntries, filename);
    setShowPdfOptions(false);
  }

  async function handleSave() {
    if (saving || !selectedGroup || !activeGroup) return;
    if (!user?.email) {
      setSaveError("La cuenta autenticada no tiene un correo para registrar quién tomó asistencia.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      await saveAttendance({
        date,
        groupKey: selectedGroup,
        groupName: activeGroup.key === "preadolescentes" ? "Preadolescentes" : activeGroup.name,
        records: draftRecords,
        takenBy: user.email,
      });
      setSuccessMessage("La asistencia se guardó correctamente.");
      setScreen("history");
      setSelectedGroup(null);
    } catch (error) {
      console.error("Error al guardar asistencia:", error);
      setSaveError("No se pudo guardar la asistencia. Verifica tu conexión y las reglas de Firestore.");
    } finally {
      setSaving(false);
    }
  }

  if (screen === "groups") {
    return (
      <section>
        <button type="button" className={`${buttonClass} mb-5`} onClick={() => setScreen("history")}>
          <ArrowLeft size={16} aria-hidden="true" /> Volver al historial
        </button>
        <h2 className="mb-1 text-xl font-bold">Selecciona un grupo</h2>
        <p className="mb-5 text-sm text-[var(--muted)]">Elige el grupo para tomar asistencia.</p>
        {(!studentsReady || !attendanceReady) && (
          <p className={`${cardClass} flex items-center gap-2 p-4 text-sm`} role="status">
            <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> Cargando grupos...
          </p>
        )}
        {(studentsError || attendanceError) && (
          <p className="mb-4 rounded-xl border border-[var(--danger)] bg-white p-3 text-sm text-[var(--danger)]" role="alert">
            {studentsError ?? attendanceError}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {AGE_GROUPS.map((group) => {
            const count = getStudentsByAgeGroup(students, group.key).length;
            const name = group.key === "preadolescentes" ? "Preadolescentes" : group.name;
            return (
              <button
                type="button"
                key={group.key}
                disabled={!studentsReady || !attendanceReady || Boolean(studentsError || attendanceError)}
                onClick={() => openEditor(group.key)}
                className={`${cardClass} p-5 text-left transition hover:-translate-y-0.5 hover:border-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <span className="flex items-center justify-between gap-3">
                  <span className="text-base font-bold">{name}</span>
                  <span className="flex items-center gap-1 text-sm text-[var(--muted)]"><Users size={15} aria-hidden="true" /> {count}</span>
                </span>
                <span className="mt-2 block text-xs text-[var(--muted)]">{group.range}</span>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  if (screen === "form" && selectedGroup && activeGroup) {
    return (
      <section>
        <button type="button" className={`${buttonClass} mb-5`} onClick={() => setScreen("groups")}>
          <ArrowLeft size={16} aria-hidden="true" /> Cambiar grupo
        </button>
        <div className={`${cardClass} p-4 sm:p-6`}>
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <p className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--primary)]"><CalendarDays size={14} aria-hidden="true" /> Asistencia</p>
              <h2 className="text-xl font-bold">{activeGroup.key === "preadolescentes" ? "Preadolescentes" : activeGroup.name}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{groupStudents.length} alumnos</p>
            </div>
            <label className="w-full text-sm font-semibold sm:w-auto">
              Fecha
              <input
                type="date"
                value={date}
                onChange={(event) => changeDate(event.target.value)}
                className="form-input mt-1 min-w-0 sm:w-[180px]"
                aria-label="Fecha de asistencia"
              />
            </label>
          </div>
          {existingEntry && (
            <p className="mb-4 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3 py-2 text-sm text-[var(--warning)]" role="status">
              Ya existe asistencia para esta fecha y grupo. Puedes editarla; los alumnos nuevos aparecen sin marcar.
            </p>
          )}
          {saveError && <p className="mb-4 rounded-xl border border-[var(--danger)] bg-white px-3 py-2 text-sm text-[var(--danger)]" role="alert">{saveError}</p>}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold">Lista de alumnos</p>
            <button type="button" onClick={markAllPresent} className={buttonClass} disabled={groupStudents.length === 0}>
              <CheckSquare size={16} aria-hidden="true" /> Marcar todos
            </button>
          </div>
          {groupStudents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-sm text-[var(--muted)]">No hay alumnos inscritos en este grupo.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
              {groupStudents.map((student) => {
                const record = draftRecords.find(({ studentId }) => studentId === student.id);
                return (
                  <li key={student.id}>
                    <label className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-3 py-2 sm:px-4">
                      <span className="min-w-0 truncate text-sm font-medium">{student.childName}</span>
                      <span className="flex shrink-0 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={record?.present ?? false}
                          onChange={(event) => updateStudentAttendance(student.id, event.target.checked)}
                          className="h-5 w-5 accent-[var(--success)]"
                        />
                        Asistió
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-3 rounded-xl bg-[var(--page)] p-3 text-sm">
            <span className="font-semibold text-[var(--success)]">Presentes: {presentCount}</span>
            <span className="font-semibold text-[var(--danger)]">Ausentes: {absentCount}</span>
          </div>
          <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <button type="button" className={buttonClass} onClick={() => setScreen("groups")} disabled={saving}>Cancelar</button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || !studentsReady || Boolean(studentsError) || !date}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (screen === "detail" && selectedEntry) {
    return (
      <section>
        <button type="button" className={`${buttonClass} mb-5`} onClick={() => setScreen("history")}>
          <ArrowLeft size={16} aria-hidden="true" /> Volver al historial
        </button>
        <div className={`${cardClass} p-4 sm:p-6`}>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-xl font-bold">{selectedEntry.groupName}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{selectedEntry.date}</p>
            </div>
            <button type="button" className={buttonClass} onClick={() => openEditor(selectedEntry.groupKey, selectedEntry.date)}>
              <Pencil size={15} aria-hidden="true" /> Editar
            </button>
          </div>
          <div className="my-4 flex gap-4 rounded-xl bg-[var(--page)] p-3 text-sm">
            <span className="font-semibold text-[var(--success)]">Presentes: {displayedPresent}</span>
            <span className="font-semibold text-[var(--danger)]">Ausentes: {displayedAbsent}</span>
          </div>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {selectedEntry.records
              .slice()
              .sort((a, b) => a.childName.localeCompare(b.childName, "es", { sensitivity: "base" }))
              .map((record) => (
                <li key={record.studentId} className="flex min-h-12 items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span>{record.childName}</span>
                  <span className={record.present ? "font-semibold text-[var(--success)]" : "font-semibold text-[var(--danger)]"}>{record.present ? "Asistió" : "Ausente"}</span>
                </li>
              ))}
          </ul>
        </div>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Asistencia</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Registra y consulta la asistencia por grupo.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => setShowPdfOptions((visible) => !visible)}
            disabled={entries.length === 0}
            className={buttonClass}
          >
            <Download size={16} aria-hidden="true" /> Descargar PDF
          </button>
          <button
            type="button"
            onClick={() => setScreen("groups")}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--secondary)] sm:w-auto"
          >
            <Plus size={17} aria-hidden="true" /> Agregar asistencia
          </button>
        </div>
      </div>

      {successMessage && (
        <p className="mb-4 rounded-xl border border-[#c6e4c9] bg-[#eef8ef] px-4 py-3 text-sm font-semibold text-[var(--success)]" role="status">
          {successMessage}
        </p>
      )}
      {attendanceError && <p className="mb-4 rounded-xl border border-[var(--danger)] bg-white p-3 text-sm text-[var(--danger)]" role="alert">{attendanceError}</p>}
      {deleteError && <p className="mb-4 rounded-xl border border-[var(--danger)] bg-white p-3 text-sm text-[var(--danger)]" role="alert">{deleteError}</p>}

      {showPdfOptions && (
        <div className={`${cardClass} mb-5 p-4`}>
          <h3 className="mb-3 text-sm font-bold">Opciones de descarga</h3>
          <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="text-xs font-semibold">
              Día
              <div className="mt-1">
                <DropdownSelect
                value={selectedPdfDate}
                onChange={(value) => {
                  setPdfDate(value);
                  setPdfGroup("all");
                }}
                ariaLabel="Día para descargar"
                options={entriesByDate.map(([day]) => ({ value: day, label: day }))}
                />
              </div>
            </label>
            <label className="text-xs font-semibold">
              Grupo
              <div className="mt-1">
                <DropdownSelect
                  value={pdfGroup}
                  onChange={(value) => setPdfGroup(value as AgeGroupKey | "all")}
                  ariaLabel="Grupo para descargar"
                  options={[
                    { value: "all", label: "Todos los grupos del día" },
                    ...pdfDayEntries.map((entry) => ({ value: entry.groupKey, label: entry.groupName })),
                  ]}
                />
              </div>
            </label>
            <button type="button" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--secondary)] disabled:cursor-not-allowed disabled:opacity-60" onClick={downloadSelectedPdf} disabled={pdfEntries.length === 0}>
              <Download size={15} aria-hidden="true" /> Descargar
            </button>
          </div>
        </div>
      )}

      {!attendanceReady ? (
        <p className={`${cardClass} flex items-center gap-2 p-5 text-sm`} role="status"><LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> Cargando historial...</p>
      ) : entriesByDate.length === 0 ? (
        <div className={`${cardClass} p-8 text-center`}>
          <FileText size={28} className="mx-auto text-[var(--muted)]" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold">No hay asistencias para mostrar</p>
          <p className="mt-1 text-xs text-[var(--muted)]">Las asistencias guardadas aparecerán aquí.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {entriesByDate.map(([day, dayEntries]) => (
            <section key={day} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold">{day}</h3>
              </div>
              <div className="grid gap-3 xl:grid-cols-2">
                {dayEntries.map((entry) => (
                  <article key={entry.id} className={`${cardClass} p-4`}>
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <h4 className="font-bold">{entry.groupName}</h4>
                        <p className="mt-1 text-xs text-[var(--muted)]">{entry.records.length} alumnos registrados</p>
                      </div>
                      <div className="flex gap-3 text-xs font-semibold">
                        <span className="text-[var(--success)]">Presentes {entry.totalPresent}</span>
                        <span className="text-[var(--danger)]">Ausentes {entry.totalAbsent}</span>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      <button type="button" className={buttonClass} onClick={() => { setSelectedEntry(entry); setScreen("detail"); }}>
                        Ver
                      </button>
                      <button type="button" className={buttonClass} onClick={() => openEditor(entry.groupKey, entry.date)}>
                        <Pencil size={14} aria-hidden="true" /> Editar
                      </button>
                      <button
                        type="button"
                        className={`${buttonClass} text-[var(--danger)]`}
                        onClick={() => {
                          setConfirmDeleteId((current) => current === entry.id ? null : entry.id);
                          setDeleteError(null);
                        }}
                        disabled={deletingId === entry.id}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Eliminar
                      </button>
                    </div>
                    {confirmDeleteId === entry.id && (
                      <div className="mt-3 rounded-xl border border-[var(--warning-border)] bg-[var(--warning-soft)] p-3">
                        <p className="text-sm font-semibold text-[var(--warning)]">¿Eliminar esta asistencia? No se puede deshacer.</p>
                        <div className="mt-3 flex justify-end gap-2">
                          <button type="button" className={buttonClass} onClick={() => setConfirmDeleteId(null)} disabled={deletingId === entry.id}>Cancelar</button>
                          <button
                            type="button"
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--danger)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                            onClick={() => void handleDelete(entry)}
                            disabled={deletingId === entry.id}
                          >
                            {deletingId === entry.id && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
                            {deletingId === entry.id ? "Eliminando..." : "Confirmar"}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
