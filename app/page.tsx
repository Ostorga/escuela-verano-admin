
"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Plus } from "lucide-react";
import DeleteConfirmationModal from "./components/delete-confirmation-modal";
import DuplicateEnrollmentModal from "./components/duplicate-enrollment-modal";
import EnrollmentModal from "./components/enrollment-modal";
import Navbar from "./components/navbar";
import Pagination from "./components/pagination";
import Sidebar from "./components/sidebar";
import StudentsTable from "./components/students-table";
import SummaryCards from "./components/summary-cards";
import AttendanceManager from "./components/attendance-manager";
import { getAgeGroupCounts } from "./lib/age-groups";
import {
  createEmptyStudentForm,
  formatAmount,
  getPaymentAmount,
  getPaymentThreshold,
  hasTwoMatchingNameParts,
  isPaymentComplete,
  WORKSHOPS,
} from "./lib/students";
import {
  createStudent,
  deleteStudent as deleteStudentFromFirebase,
  subscribeStudents,
  updateStudent,
} from "./lib/firebase/students";
import type { Student, StudentForm } from "./types/student";

export default function Home() {
  const [students, setStudents] = useState<Student[]>([]);
  const [ready, setReady] = useState(false);
  const [firebaseError, setFirebaseError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [duplicateStudentName, setDuplicateStudentName] = useState<string | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeView, setActiveView] = useState<"enrollments" | "attendance">("enrollments");
  const [form, setForm] = useState<StudentForm>(createEmptyStudentForm);

  useEffect(() => {
    const unsubscribe = subscribeStudents(
      (studentsFromFirebase) => {
        setStudents(studentsFromFirebase);
        setReady(true);
        setFirebaseError(null);
      },
      (error) => {
        console.error("Error al obtener estudiantes:", error);
        setFirebaseError("No se pudieron cargar los estudiantes.");
        setReady(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const orderedStudents = useMemo(() => students
    .map((student, index) => ({ student, index }))
    .sort((a, b) => {
      if (a.student.enrolledAt === undefined) return b.student.enrolledAt === undefined ? a.index - b.index : 1;
      if (b.student.enrolledAt === undefined) return -1;
      return b.student.enrolledAt - a.student.enrolledAt || a.index - b.index;
    })
    .map(({ student }) => student), [students]);
  const filtered = useMemo(() => orderedStudents.filter((student) => {
    const term = search.toLowerCase().trim();
    const matchesSearch = student.childName.toLowerCase().includes(term);
    const matchesPayment = paymentFilter === "all" || (paymentFilter === "paid" ? isPaymentComplete(student.amountPaid, student.age) : !isPaymentComplete(student.amountPaid, student.age));
    return matchesSearch && matchesPayment;
  }), [orderedStudents, search, paymentFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / 10));
  const visibleStudents = filtered.slice((page - 1) * 10, page * 10);
  const paidCount = students.filter((student) => isPaymentComplete(student.amountPaid, student.age)).length;
  const partialPaymentCount = students.filter((student) => {
    const amount = getPaymentAmount(student.amountPaid);
    return amount > 0 && amount < getPaymentThreshold(student.age);
  }).length;
  const noPaymentCount = students.filter((student) => getPaymentAmount(student.amountPaid) <= 0).length;
  const maleCount = students.filter((student) => student.gender === "M").length;
  const femaleCount = students.filter((student) => student.gender === "F").length;
  const shirtSizeCounts = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((student) => {
      const size = student.shirtSize.trim() || "Sin especificar";
      counts.set(size, (counts.get(size) ?? 0) + 1);
    });
    return Array.from(counts, ([size, count]) => ({ size, count }))
      .sort((a, b) => a.size.localeCompare(b.size, "es", { numeric: true }));
  }, [students]);
  const workshopCounts = WORKSHOPS.map((workshop) => ({
    workshop,
    count: students.filter((student) => student.workshop === workshop).length
  }));
  const ageGroupCounts = useMemo(() => getAgeGroupCounts(students), [students]);

  useEffect(() => { setPage(1); }, [search, paymentFilter]);

  function openCreate() {
    setEditing(null);
    setForm(createEmptyStudentForm());
    setModalOpen(true);
  }

  function openEdit(student: Student) {
    setEditing(student);
    setForm({
      childName: student.childName,
      gender: student.gender ?? "",
      age: student.age ? String(student.age) : "",
      location: student.location ?? "",
      guardianName: student.guardianName,
      enrolledBy: student.enrolledBy,
      shirtSize: student.shirtSize ?? "",
      phoneNumber: (student.phoneNumber ?? "").replace(/\D/g, "").slice(0, 8),
      multimediaAuthorized: student.multimediaAuthorized,
      amountPaid: student.amountPaid
        ? /[.,]/.test(student.amountPaid) ? student.amountPaid.replace(",", ".") : `${student.amountPaid}.00`
        : "",
      workshop: student.workshop ?? ""
    });
    setModalOpen(true);
  }

  async function saveStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveStudentData(false);
  }

  async function saveStudentData(allowDuplicate: boolean) {
    if (saving) return false;

    const childName = form.childName.trim();
    const guardianName = form.guardianName.trim();
    const enrolledBy = form.enrolledBy.trim();
    const phoneNumber = form.phoneNumber.replace(/\D/g, "").slice(0, 8);

    if (
      !childName ||
      !guardianName ||
      !enrolledBy ||
      !phoneNumber
    ) {
      return false;
    }

    if (!editing && !allowDuplicate) {
      const duplicate = students.find(
        (student) => hasTwoMatchingNameParts(student.childName, childName)
      );
      if (duplicate) {
        setDuplicateStudentName(duplicate.childName);
        return false;
      }
    }

    const studentData = {
      childName,
      ...(form.gender ? { gender: form.gender } : {}),
      age: Number(form.age) || 0,
      location: form.location.trim(),
      guardianName,
      enrolledBy,
      shirtSize: form.shirtSize.trim(),
      phoneNumber,
      multimediaAuthorized: form.multimediaAuthorized,
      amountPaid: formatAmount(form.amountPaid),
      workshop: form.workshop
    };

    const saveStartedAt = Date.now();
    let saved = false;
    setSaving(true);

    try {
      if (editing) {
        await updateStudent(editing.id, studentData);
      } else {
        await createStudent({ ...studentData, enrolledAt: Date.now() });
        setPage(1);
      }

      saved = true;
    } catch (error) {
      console.error("Error al guardar estudiante:", error);
      window.alert("No se pudo guardar la inscripción en Firebase.");
    } finally {
      const remainingTime = Math.max(0, 1000 - (Date.now() - saveStartedAt));
      if (remainingTime > 0) {
        await new Promise((resolve) => setTimeout(resolve, remainingTime));
      }
      setSaving(false);
    }

    if (saved) {
      setModalOpen(false);
      setDuplicateStudentName(null);
    }
    return saved;
  }

  async function confirmDuplicateEnrollment() {
    await saveStudentData(true);
  }

function deleteStudent(student: Student) {
  setStudentToDelete(student);
}

async function confirmDeleteStudent() {
  if (!studentToDelete || deleting) return;

  setDeleting(true);
  try {
    await deleteStudentFromFirebase(studentToDelete.id);
    setExpandedStudentId((current) =>
      current === studentToDelete.id ? null : current
    );
    setStudentToDelete(null);
  } catch (error) {
    console.error("Error al eliminar estudiante:", error);
    window.alert("No se pudo eliminar la inscripción de Firebase.");
  } finally {
    setDeleting(false);
  }
}

  return (
    <div className="min-h-screen">
      <Navbar onToggleMenu={() => setMobileNav(!mobileNav)} />

      <div className="mx-auto flex max-w-[1600px]">
        <Sidebar
          mobileNav={mobileNav}
          sidebarCollapsed={sidebarCollapsed}
          activeView={activeView}
          studentCount={students.length}
          onCloseMobileNav={() => setMobileNav(false)}
          onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
          onNavigate={(view) => {
            setActiveView(view);
            setMobileNav(false);
          }}
        />

        <main className="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-6 lg:py-10 xl:px-10">
          <div className="mx-auto max-w-[1180px]">
            {activeView === "attendance" ? (
              <AttendanceManager
                students={students}
                studentsReady={ready}
                studentsError={firebaseError}
              />
            ) : (
              <>
            <div className="mb-8 flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div>
                <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--secondary)]"><CalendarDays size={14} aria-hidden="true" /> ESCUELA DE VERANO / 2026</p>
                <h1 className="text-3xl font-bold tracking-tight text-[var(--secondary)] sm:text-[34px]">Inscripciones</h1>
                <p className="mt-2 text-sm text-[var(--secondary)]">Gestiona los niños inscritos y el estado de sus pagos.</p>
              </div>
              <button onClick={openCreate} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--surface)] transition hover:bg-[var(--secondary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] md:w-auto">
                <Plus size={17} aria-hidden="true" /> Nueva inscripción
              </button>
            </div>

            <SummaryCards
              studentCount={students.length}
              maleCount={maleCount}
              femaleCount={femaleCount}
              paid={paidCount}
              partial={partialPaymentCount}
              none={noPaymentCount}
              sizes={shirtSizeCounts}
              workshops={workshopCounts}
              ageGroups={ageGroupCounts}
            />

            <section className="overflow-visible rounded-2xl border border-[#dfe5df] bg-white shadow-[0_8px_30px_rgba(45,65,45,0.09)]">
              <StudentsTable
                students={visibleStudents}
                exportStudents={filtered}
                filteredCount={filtered.length}
                search={search}
                paymentFilter={paymentFilter}
                expandedStudentId={expandedStudentId}
                onSearchChange={setSearch}
                onPaymentFilterChange={setPaymentFilter}
                onToggleExpanded={(studentId) => setExpandedStudentId((current) => current === studentId ? null : studentId)}
                onEdit={openEdit}
                onDelete={deleteStudent}
              />
              <Pagination page={page} totalPages={totalPages} totalCount={filtered.length} onPageChange={setPage} />
            </section>

            <p className="mt-5 text-center text-[11px] text-[#aaa1a1]">
              {firebaseError
                ? firebaseError
                : !ready
                  ? "Cargando estudiantes..."
                  : "Datos sincronizados con Firebase en tiempo real."}
            </p>
              </>
            )}
          </div>
        </main>
      </div>

      {modalOpen && !duplicateStudentName && (
        <EnrollmentModal
          form={form}
          editing={editing}
          saving={saving}
          onFormChange={setForm}
          onSubmit={saveStudent}
          onClose={() => setModalOpen(false)}
        />
      )}
      {modalOpen && duplicateStudentName && (
        <DuplicateEnrollmentModal
          studentName={duplicateStudentName}
          saving={saving}
          onConfirm={confirmDuplicateEnrollment}
          onCancel={() => {
            setDuplicateStudentName(null);
            setModalOpen(false);
          }}
        />
      )}
      {studentToDelete && (
        <DeleteConfirmationModal
          student={studentToDelete}
          deleting={deleting}
          onConfirm={confirmDeleteStudent}
          onClose={() => {
            if (!deleting) setStudentToDelete(null);
          }}
        />
      )}
    </div>
  );
}
