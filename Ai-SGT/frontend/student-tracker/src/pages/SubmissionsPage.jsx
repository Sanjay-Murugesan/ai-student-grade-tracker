import React, { useEffect, useState } from "react";

import {
  getSubmissionFile,
  getSubmissions,
  updateSubmission,
} from "../services/api";

export default function SubmissionsPage() {

  const [submissions, setSubmissions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [openingFileId, setOpeningFileId] = useState(null);

  useEffect(() => {
    fetchSubmissions();
  }, []);

  const fetchSubmissions = async () => {

    try {

      const res = await getSubmissions();

      setSubmissions(res.data || []);

    } catch (err) {

      console.error("Failed to load submissions", err);

    } finally {

      setLoading(false);

    }
  };

  const handleGrade = async (submission) => {

    const marks = prompt("Enter marks");

    if (marks === null) return;

    const feedback = prompt("Enter feedback");

    try {

      await updateSubmission(
        submission.submissionId,
        {
          ...submission,
          marks: Number(marks),
          feedback,
          status: "GRADED",
        }
      );

      alert("Submission graded!");

      fetchSubmissions();

    } catch (err) {

      console.error("Failed to update grade", err);

    }
  };

  const handleViewFile = async (submission) => {
    const previewWindow = window.open("about:blank", "_blank");
    if (!previewWindow) {
      alert("Allow pop-ups to view the submitted file.");
      return;
    }
    previewWindow.opener = null;
    setOpeningFileId(submission.submissionId);

    try {
      const response = await getSubmissionFile(submission.submissionId);
      const fileUrl = URL.createObjectURL(response.data);
      previewWindow.location.href = fileUrl;
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
    } catch (err) {
      previewWindow.close();
      alert(err.response?.data?.message || "Could not open the submitted file.");
    } finally {
      setOpeningFileId(null);
    }
  };

  if (loading) {
    return <div>Loading submissions...</div>;
  }

  return (
    <div className="container mt-4">

      <div className="d-flex justify-content-between align-items-center mb-4">

        <div>

          <h2>Submissions Management</h2>

          <p className="text-muted">
            Review and grade student submissions
          </p>

        </div>

      </div>

      <div className="card shadow-sm border-0">

        <div className="card-body">

          <table className="table table-hover align-middle">

            <thead>

              <tr>

                <th>ID</th>

                <th>Student</th>

                <th>Assignment</th>

                <th>File</th>

                <th>Status</th>

                <th>Marks</th>

                <th>Feedback</th>

                <th>Actions</th>

              </tr>

            </thead>

            <tbody>

              {submissions.map((submission) => (

                <tr key={submission.submissionId}>

                  <td>{submission.submissionId}</td>

                  <td>{submission.studentId}</td>

                  <td>{submission.assignmentId}</td>

                  <td>
                    {submission.filePath ? (
                      <button
                        className="btn btn-sm btn-outline-primary"
                        disabled={openingFileId === submission.submissionId}
                        onClick={() => handleViewFile(submission)}
                      >
                        {openingFileId === submission.submissionId
                          ? "Opening..."
                          : submission.originalFileName || "View / Download"}
                      </button>
                    ) : (
                      "-"
                    )}
                  </td>

                  <td>{submission.status}</td>

                  <td>{submission.marks || "-"}</td>

                  <td>{submission.feedback || "-"}</td>

                  <td>

                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() =>
                        handleGrade(submission)
                      }
                    >
                      Grade
                    </button>

                  </td>

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      </div>

    </div>
  );
}