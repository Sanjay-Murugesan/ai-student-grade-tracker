import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import { getAiInsights, getGradesByStudent, getStudentByUserId, getStudents } from "../services/api";
import { average } from "../utils/portal";
import "../styles/portal.css";

export default function AIInsightsPage() {
  const { user } = useContext(AuthContext);
  const [studentId, setStudentId] = useState("");
  const [students, setStudents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [grades, setGrades] = useState([]);
  const [insights, setInsights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadStudentContext = useCallback(async (id) => {
    const [gradeResponse, insightResponse] = await Promise.all([
      getGradesByStudent(id),
      getAiInsights(id),
    ]);

    return {
      grades: Array.isArray(gradeResponse?.data) ? gradeResponse.data : [],
      summary: insightResponse?.data || null,
      insights: Array.isArray(insightResponse?.data?.insights)
        ? insightResponse.data.insights
        : [],
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function preloadStudent() {
      if (user?.role === "INSTRUCTOR") {
        try {
          const response = await getStudents();
          if (active) setStudents(Array.isArray(response?.data) ? response.data : []);
        } catch (err) {
          if (active) setError(err?.response?.data?.message || "Could not load students.");
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      if (!user?.id || user?.role !== "STUDENT") {
        setLoading(false);
        return;
      }

      try {
        const studentResponse = await getStudentByUserId(user.id);
        const detectedId = studentResponse?.data?.studentId;

        if (!active) return;
        if (!detectedId) {
          setLoading(false);
          return;
        }

        setStudentId(String(detectedId));
        const context = await loadStudentContext(detectedId);
        if (!active) return;
        setGrades(context.grades);
        setSummary(context.summary);
        setInsights(context.insights);
      } catch (err) {
        if (!active) return;
        console.error("AI insights preload failed", err);
        setError("We could not load AI insights for this profile.");
      } finally {
        if (active) setLoading(false);
      }
    }

    preloadStudent();
    return () => {
      active = false;
    };
  }, [loadStudentContext, user?.id, user?.role]);

  async function handleLookup(event) {
    event.preventDefault();
    if (!studentId.trim()) {
      setError("Select a student to load insights.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      const context = await loadStudentContext(studentId.trim());
      setGrades(context.grades);
      setSummary(context.summary);
      setInsights(context.insights);
    } catch (err) {
      console.error("AI insights lookup failed", err);
      setSummary(null);
      setGrades([]);
      setInsights([]);
      setError(
        err?.response?.data?.error ||
          "Could not load grade and attendance insights for this student."
      );
    } finally {
      setLoading(false);
    }
  }

  const scoreAverage = useMemo(
    () => summary?.averageMarks ?? average(grades.map((grade) => Number(grade.marks ?? grade.score) || 0)),
    [grades, summary]
  );
  const attendanceAverage = Number(summary?.averageAttendance) || 0;
  const trend = useMemo(() => {
    if (grades.length < 2) return "We need more grade data before a trend can be inferred.";

    const ordered = [...grades].sort((left, right) => new Date(left.gradedAt || 0) - new Date(right.gradedAt || 0));
    const firstHalf = ordered.slice(0, Math.ceil(ordered.length / 2));
    const secondHalf = ordered.slice(Math.ceil(ordered.length / 2));
    const earlierAverage = average(firstHalf.map((grade) => Number(grade.marks ?? grade.score) || 0));
    const laterAverage = average(secondHalf.map((grade) => Number(grade.marks ?? grade.score) || 0));

    if (laterAverage > earlierAverage) return "Recent grades are trending upward, which is a positive sign.";
    if (laterAverage < earlierAverage) return "Recent grades dipped compared with earlier work, so intervention may help.";
    return "The trend is currently stable across recorded grades.";
  }, [grades]);

  return (
    <div className="portal-page">
      <section className="portal-hero">
        <div className="portal-hero-copy">
          <div className="portal-kicker">Grade and attendance analysis</div>
          <h1>AI insights</h1>
          <p>
            Review actual grades, attendance, and recent performance patterns. For a future score
            forecast, use the separate prediction page.
          </p>
        </div>
        <div className="portal-hero-side">
          <div className="portal-glass">
            <strong>{user?.role === "INSTRUCTOR" ? "Lookup any student" : "Your performance lens"}</strong>
            <p>These indicators are based on saved academic records.</p>
          </div>
        </div>
      </section>

      <section className="portal-card">
        <div className="portal-card-header">
          <div>
            <h3 className="portal-card-title">Student lookup</h3>
            <p className="portal-card-subtitle">Load saved grade trends and attendance indicators for a student.</p>
          </div>
          <Link className="portal-button soft" to="/ai-predict">Run score prediction</Link>
        </div>

        <form className="portal-inline-form" onSubmit={handleLookup}>
          <div className="portal-field">
            {user?.role === "INSTRUCTOR" ? (
              <>
                <label htmlFor="insightStudentId">Student</label>
                <select
                  id="insightStudentId"
                  value={studentId}
                  onChange={(event) => {
                    setStudentId(event.target.value);
                    setSummary(null);
                    setGrades([]);
                    setInsights([]);
                    setError("");
                  }}
                  required
                >
                  <option value="">Select a student</option>
                  {students.map((student) => (
                    <option key={student.studentId} value={String(student.studentId)}>
                      {student.name} (ID {student.studentId})
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <>
                <label htmlFor="insightStudentId">Your student ID</label>
                <input
                  id="insightStudentId"
                  value={studentId}
                  readOnly
                  placeholder="Student ID loads from your profile"
                />
              </>
            )}
          </div>
          <button className="portal-button primary" disabled={loading} type="submit">
            {loading ? "Loading..." : "Load grade insights"}
          </button>
        </form>

        {error ? <div className="portal-error" style={{ marginTop: 16 }}>{error}</div> : null}
      </section>

      {loading ? (
        <section className="portal-card">
          <div className="portal-empty">
            <h4>Loading grade and attendance data...</h4>
            <p>Saved records are being analyzed.</p>
          </div>
        </section>
      ) : summary ? (
        <section className="portal-grid-equal">
          <article className="portal-card">
            <div className="portal-card-header">
              <div>
                <h3 className="portal-card-title">Current performance</h3>
                <p className="portal-card-subtitle">Actual values from saved grades and attendance.</p>
              </div>
            </div>

            <div className="portal-kpi-grid">
              <div className="portal-kpi">
                <strong>{Number(scoreAverage).toFixed(1)}%</strong>
                <span>Average recorded grade</span>
              </div>
              <div className="portal-kpi">
                <strong>{attendanceAverage.toFixed(1)}%</strong>
                <span>Average attendance</span>
              </div>
              <div className="portal-kpi">
                <strong>{grades.length}</strong>
                <span>Saved grade records</span>
              </div>
            </div>
          </article>

          <article className="portal-card">
            <div className="portal-card-header">
              <div>
                <h3 className="portal-card-title">Trends and indicators</h3>
                <p className="portal-card-subtitle">This page describes existing records; it does not generate a score forecast.</p>
              </div>
            </div>

            <div className="portal-stack">
              <div className="portal-list-item">
                <div>
                  <strong>Grade trend</strong>
                  <p>{trend}</p>
                </div>
              </div>
              {insights.map((insight) => (
                <div className="portal-list-item" key={insight}>
                  <div>
                    <strong>Recorded indicator</strong>
                    <p>{insight}</p>
                  </div>
                </div>
              ))}
            </div>
          </article>
        </section>
      ) : (
        <section className="portal-card">
          <div className="portal-empty">
            <h4>No grade insights loaded yet</h4>
            <p>Select a student above to review their saved grades and attendance.</p>
          </div>
        </section>
      )}
    </div>
  );
}
