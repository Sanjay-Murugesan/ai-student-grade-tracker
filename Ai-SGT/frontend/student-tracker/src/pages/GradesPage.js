import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  addGrade,
  updateGrade,
  deleteGrade,
  getStudents,
  getCourses,
  getInstructorByUserId,
  getGradesByStudent,
  getGpaSummary,
  getStudentByUserId,
} from "../services/api";

import StudentChart from "../components/StudentChart";
import "../styles/grades.css";
import { AuthContext } from "../context/AuthContext";

function cleanId(raw) {
  if (raw === null || raw === undefined) return "";
  return raw.toString().trim().replace(/\.+$/g, "").replace(/[^\d]/g, "");
}

export default function GradesPage() {
  const { user } = useContext(AuthContext);

  const isTeacher = user?.role === "INSTRUCTOR";

  const [students, setStudents] = useState([]);
  const [courses, setCourses] = useState([]);
  const [studentProfile, setStudentProfile] = useState(null);
  const [gpaSummary, setGpaSummary] = useState(null);
  const [viewStudentId, setViewStudentId] = useState("");
  const [grades, setGrades] = useState([]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const [editingGrade, setEditingGrade] = useState(null);

  const [form, setForm] = useState({
    studentId: "",
    courseId: "",
    internalMarks: "",
    semesterMarks: "",
    assignmentMarks: "",
    semester: "",
  });

  const fetchGrades = useCallback(async (rawStudentId) => {
    setMessage(null);

    const studentIdClean = cleanId(rawStudentId);

    if (!studentIdClean) {
      setGrades([]);
      setGpaSummary(null);
      setMessage("Please select a valid student to view grades.");
      return;
    }

    setLoading(true);
    setViewStudentId(studentIdClean);

    try {
      console.log(`Requesting grades for student -> /grades/student/${studentIdClean}`);

      const [res, summaryResponse] = await Promise.all([
        getGradesByStudent(studentIdClean),
        getGpaSummary(studentIdClean),
      ]);

      const gradesData = Array.isArray(res.data) ? res.data : [];

      setGrades(gradesData);
      setGpaSummary(summaryResponse?.data || null);

      if (gradesData.length === 0) {
        setMessage("No grades found for this student.");
      }
    } catch (err) {
      console.error("Failed to fetch grades:", err);
      setMessage("Failed to fetch grades. Check server and CORS.");
      setGrades([]);
      setGpaSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isTeacher) {
      Promise.all([
        getStudents(),
        getCourses(),
        user?.id ? getInstructorByUserId(user.id) : Promise.resolve(null),
      ])
        .then(([studentResponse, courseResponse, instructorResponse]) => {
          setStudents(Array.isArray(studentResponse?.data) ? studentResponse.data : []);
          const allCourses = Array.isArray(courseResponse?.data) ? courseResponse.data : [];
          const instructorId = instructorResponse?.data?.instructorId;
          setCourses(
            allCourses.filter(
              (course) => instructorId != null && String(course.instructorId) === String(instructorId)
            )
          );
        })
        .catch((err) => {
          console.error("Failed to load students or courses", err);
          setMessage("Failed to load students or courses from server.");
        });
    } else if (user?.id) {
      getCourses()
        .then((res) => {
          setCourses(Array.isArray(res.data) ? res.data : []);
        })
        .catch((err) => {
          console.error("Failed to load courses", err);
          setMessage("Failed to load course details from server.");
        });

      getStudentByUserId(user.id)
        .then((res) => {
          const student = res.data;

          if (student?.studentId) {
            setStudentProfile(student);
              setViewStudentId(String(student.studentId));

            setForm((prev) => ({
              ...prev,
              studentId: String(student.studentId),
            }));

            fetchGrades(student.studentId);
          } else {
            setMessage("Student profile not found for this account.");
          }
        })
        .catch((err) => {
          console.error("Failed to load student profile", err);
          setMessage("Failed to load student profile.");
        });
    }
  }, [fetchGrades, isTeacher, user]);

  const handleStudentSelection = (studentId) => {
    const selectedStudent = students.find(
      (student) => String(student.studentId) === String(studentId)
    );
    setViewStudentId(studentId);
    setStudentProfile(selectedStudent || null);
    setForm((prev) => ({ ...prev, studentId }));
    if (studentId) {
      fetchGrades(studentId);
    } else {
      setGrades([]);
      setGpaSummary(null);
      setMessage(null);
    }
  };

  const resetForm = () => {
    setEditingGrade(null);

    setForm({
      studentId: "",
      courseId: "",
      internalMarks: "",
      semesterMarks: "",
      assignmentMarks: "",
      semester: "",
    });
  };

  const handleAddGrade = async (e) => {
    e.preventDefault();

    setMessage(null);

    const studentIdClean = cleanId(form.studentId);
    const courseIdClean = cleanId(form.courseId);

    if (
      !studentIdClean
      || !courseIdClean
      || form.internalMarks === ""
      || form.semesterMarks === ""
      || form.assignmentMarks === ""
      || form.semester === ""
    ) {
      setMessage("Select a student, course, and semester, then enter all three marks.");
      return;
    }

    if (!isTeacher) {
      setMessage("Only teachers can add or edit grades.");
      return;
    }

    setLoading(true);

    try {
      const assignmentMarksValue = Number(form.assignmentMarks) || 0;

      const payload = {
        studentId: Number(studentIdClean),
        courseId: Number(courseIdClean),

        internalMarks: Number(form.internalMarks) || 0,
        semesterMarks: Number(form.semesterMarks) || 0,
        assignmentMarks: assignmentMarksValue,

        semester: form.semester ? Number(form.semester) : null,
      };

      if (editingGrade) {
        await updateGrade(editingGrade.gradeId, {
          ...editingGrade,
          ...payload,
          marks: null,
          score: null,
        });

        setMessage("Grade updated successfully.");
      } else {
        await addGrade(payload);

        setMessage("Grade added successfully.");
      }

      setEditingGrade(null);

      setForm({
        studentId: "",
        courseId: "",
        internalMarks: "",
        semesterMarks: "",
        assignmentMarks: "",
        semester: "",
      });

      setViewStudentId(studentIdClean);
      await fetchGrades(studentIdClean);
    } catch (err) {
      console.error("Error saving grade:", err);
      setMessage("Failed to save grade. Check server logs and connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleEditGrade = (grade) => {
    setEditingGrade(grade);

    setForm({
      studentId: grade.studentId ? String(grade.studentId) : "",
      courseId: grade.courseId ? String(grade.courseId) : "",
      internalMarks: grade.internalMarks ?? "",
      semesterMarks: grade.semesterMarks ?? "",
      assignmentMarks: grade.assignmentMarks ?? "",
      semester: grade.semester ?? "",
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  const handleDeleteGrade = async (gradeId, studentId) => {
    const confirmDelete = window.confirm("Are you sure you want to delete this grade?");

    if (!confirmDelete) return;

    setLoading(true);
    setMessage(null);

    try {
      await deleteGrade(gradeId);

      setMessage("Grade deleted successfully.");

      await fetchGrades(studentId);
    } catch (err) {
      console.error("Error deleting grade:", err);
      setMessage("Failed to delete grade.");
    } finally {
      setLoading(false);
    }
  };

  const courseMap = useMemo(() => {
    const map = new Map();

    courses.forEach((course) => {
      map.set(String(course.courseId), course);
    });

    return map;
  }, [courses]);

  const stats = useMemo(() => {
    const total = grades.length;

    const sum = grades.reduce((acc, grade) => {
      return acc + Number(grade.score || grade.marks || grade.assignmentMarks || 0);
    }, 0);

    const avg = total > 0 ? Math.round(sum / total) : 0;

    const max = grades.reduce((acc, grade) => {
      return Math.max(acc, Number(grade.score || grade.marks || grade.assignmentMarks || 0));
    }, 0);

    return {
      total,
      avg,
      max,
    };
  }, [grades]);

  const allMarkComponentsEntered = [
    form.internalMarks,
    form.semesterMarks,
    form.assignmentMarks,
  ].every((value) => value !== "");
  const calculatedFinalMark = allMarkComponentsEntered
    ? Number((
        Number(form.internalMarks)
        + Number(form.semesterMarks)
        + Number(form.assignmentMarks)
      ).toFixed(2))
    : "";

  const gridClass = isTeacher ? "grades-grid" : "grades-grid single";

 return (
  <div className="grades-container fade-page">

    <div className="grades-hero">

      <div>
        <h1 className="grades-main-title">
          📊 Student Performance Dashboard
        </h1>

        <p className="grades-main-subtitle">
          Track marks, GPA, courses and academic performance.
        </p>
      </div>

      <div className="grades-hero-badge">
        {grades.length} Records
      </div>

    </div>

    {message && (
      <div className="grades-alert">
        {message}
      </div>
    )}

    <div className={gridClass}>

      {isTeacher && (

        <div className="grades-card">

          <h5 className="grades-card-title">
            ✏️ {editingGrade ? "Edit Grade" : "Add Grade"}
          </h5>

          <form
            onSubmit={handleAddGrade}
            className="grades-form"
          >

            <label className="grades-label">
              Student

              <select
                className="grades-input"
                required
                value={form.studentId}
                onChange={(e) => handleStudentSelection(e.target.value)}
              >

                <option value="">
                  Select Student
                </option>

                {students.map((student)=>(
                  <option
                    key={student.studentId}
                    value={String(student.studentId)}
                  >
                    {student.name}
                  </option>
                ))}

              </select>
            </label>

            <label className="grades-label">
              Course

              <select
                className="grades-input"
                required
                value={form.courseId}
                onChange={(e) =>
                  setForm({
                    ...form,
                    courseId: e.target.value,
                  })
                }
              >
                <option value="">Select Course</option>
                {courses.map((course) => (
                  <option key={course.courseId} value={String(course.courseId)}>
                    {course.courseName}
                  </option>
                ))}
              </select>
            </label>

            <label className="grades-label">
              Internal Marks

              <input
                type="number"
                min="0"
                max="30"
                step="0.01"
                required
                className="grades-input"
                placeholder="Internal marks"
                value={form.internalMarks}
                onChange={(e)=>
                  setForm({
                    ...form,
                    internalMarks:e.target.value,
                  })
                }
              />
            </label>

            <label className="grades-label">
              Semester Marks

              <input
                type="number"
                min="0"
                max="50"
                step="0.01"
                required
                className="grades-input"
                placeholder="Semester marks"
                value={form.semesterMarks}
                onChange={(e)=>
                  setForm({
                    ...form,
                    semesterMarks:e.target.value,
                  })
                }
              />
            </label>

            <label className="grades-label">
              Assignment Marks

              <input
                type="number"
                required
                min="0"
                max="20"
                step="0.01"
                className="grades-input"
                placeholder="Assignment marks"
                value={form.assignmentMarks}
                onChange={(e)=>
                  setForm({
                    ...form,
                    assignmentMarks:e.target.value,
                  })
                }
              />
            </label>

            <label className="grades-label">
              Current Semester Number

              <input
                type="number"
                min="1"
                required
                className="grades-input"
                placeholder="Current semester number"
                value={form.semester}
                onChange={(e)=>
                  setForm({
                    ...form,
                    semester:e.target.value,
                  })
                }
              />
            </label>

            <label className="grades-label">
              Final Mark (out of 100)

              <input
                type="number"
                className="grades-input"
                value={calculatedFinalMark}
                readOnly
                aria-label="Final Mark (out of 100)"
              />
            </label>

            <button
              className="grades-btn primary"
              disabled={loading}
            >
              {loading
                ? "Saving..."
                : editingGrade
                ? "Update Grade"
                : "Add Grade"}
            </button>

            <p className="grades-form-note">
              Enter internal marks out of 30, semester marks out of 50, and assignment marks out of 20.
              The final mark is their sum, out of 100.
            </p>

            {editingGrade && (

              <button
                type="button"
                className="grades-btn ghost"
                onClick={resetForm}
              >
                Cancel Edit
              </button>

            )}

          </form>

        </div>

      )}

      <div className="grades-card stats">

        <h5 className="grades-card-title">
          📈 Overview
        </h5>

        <div className="modern-stats-grid">

          <div className="modern-stat-card">
            <span>📚 Total Grades</span>
            <h2>{stats.total}</h2>
          </div>

          <div className="modern-stat-card">
            <span>📈 Average</span>
            <h2>{stats.avg}</h2>
          </div>

          <div className="modern-stat-card">
            <span>🏆 Highest</span>
            <h2>{stats.max}</h2>
          </div>

          <div className="modern-stat-card">
            <span>🎯 GPA</span>
            <h2>
              {Number(gpaSummary?.gpa ?? studentProfile?.gpa ?? 0).toFixed(2)}
            </h2>
          </div>

        </div>

      </div>

    </div>

    <div className="grades-list-card">

      <div className="grades-list-header">

        <h5 className="grades-card-title">
          🎓 Student Grades
        </h5>

        <span className="grades-count">
          {grades.length} entries
        </span>
        {isTeacher && (
          <label className="grades-view-student">
            View grades for
            <select
              className="grades-input"
              aria-label="View grades for student"
              value={viewStudentId}
              onChange={(e) => handleStudentSelection(e.target.value)}
            >
              <option value="">Select student</option>
              {students.map((student) => (
                <option key={student.studentId} value={String(student.studentId)}>
                  {student.name} (ID {student.studentId})
                </option>
              ))}
            </select>
          </label>
        )}

      </div>

      {grades.length===0 ? (

        <div className="grades-empty">
          {isTeacher && !viewStudentId
            ? "Select a student to view their grades."
            : "No grades found for this student."}
        </div>

      ) : (

        <div className="grades-list">

          {grades.map((grade)=>{

            const course = courseMap.get(String(grade.courseId));

            const maxMarks = 100;

            const currentScore =
              grade.marks ??
              grade.score ??
              grade.assignmentMarks ??
              0;

            const progress =
              maxMarks
                ? Math.min(
                    100,
                    Math.round(
                      (Number(currentScore)/maxMarks)*100
                    )
                  )
                : null;

            return (

              <div
                key={grade.gradeId}
                className="grades-item"
              >

                <div className="grades-item-main">

                  <div className="grades-item-title">
                    📘 {course?.courseName || (grade.courseId ? `Course #${grade.courseId}` : "Semester grade")}
                  </div>

                  <div className="grades-item-meta">
                    {grade.courseId ? `Course ID: ${grade.courseId}` : ""}
                    {grade.semester
                      ? ` · Sem ${grade.semester}`
                      : ""}
                  </div>

                  {grade.feedback && (
                    <div className="grades-item-meta">
                      Feedback: {grade.feedback}
                    </div>
                  )}

                </div>

                <div className="grades-item-score">

                  <div className="grades-score-pill">
                    🎯 {currentScore}
                    {maxMarks
                      ? ` / ${maxMarks}`
                      : ""}
                  </div>

                  {progress !== null && (

                    <div className="grades-progress">

                      <div
                        className="grades-progress-bar"
                        style={{
                          width:`${progress}%`,
                        }}
                      ></div>

                    </div>

                  )}

                  {isTeacher && (

                    <div className="grades-item-actions">

                      <button
                        type="button"
                        className="grades-small-btn edit"
                        onClick={() =>
                          handleEditGrade(grade)
                        }
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="grades-small-btn delete"
                        onClick={() =>
                          handleDeleteGrade(
                            grade.gradeId,
                            grade.studentId
                          )
                        }
                      >
                        Delete
                      </button>

                    </div>

                  )}

                </div>

              </div>

            );

          })}

        </div>

      )}

    </div>

    {grades.length > 0 && (

      <div className="grades-chart-card">

        <h5 className="grades-card-title">
          📊 Performance Chart
        </h5>

        <StudentChart grades={grades} />

      </div>

    )}

  </div>
);

      
}