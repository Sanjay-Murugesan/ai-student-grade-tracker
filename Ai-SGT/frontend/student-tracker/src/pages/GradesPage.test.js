import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import GradesPage from './GradesPage';
import * as api from '../services/api';

jest.mock('../services/api');

describe('GradesPage', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        api.getCourses.mockResolvedValue({
            data: [{ courseId: 1, courseName: 'Test Course', instructorId: 3 }],
        });
        api.getInstructorByUserId.mockResolvedValue({
            data: { instructorId: 3 },
        });
        api.getGpaSummary.mockResolvedValue({ data: { gpa: 8.5 } });
    });

    test('loads student grades on mount for student role', async () => {
        api.getStudentByUserId.mockResolvedValue({ data: { studentId: 1, name: 'Alice' } });
        api.getGradesByStudent.mockResolvedValue({
            data: [
                {
                    gradeId: 1,
                    studentId: 1,
                    courseId: 1,
                    marks: 85,
                    score: 85,
                    grade: 'A+',
                    gradePoints: 9,
                    feedback: 'Good work!',
                },
            ],
        });

        render(
            <MemoryRouter>
                <AuthContext.Provider value={{ user: { id: 10, role: 'STUDENT' } }}>
                    <GradesPage />
                </AuthContext.Provider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(api.getStudentByUserId).toHaveBeenCalledWith(10);
            expect(api.getGradesByStudent).toHaveBeenCalledWith('1');
        });
    });

    test('shows empty state when no grades exist', async () => {
        api.getStudentByUserId.mockResolvedValue({ data: { studentId: 1, name: 'Alice' } });
        api.getGradesByStudent.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter>
                <AuthContext.Provider value={{ user: { id: 10, role: 'STUDENT' } }}>
                    <GradesPage />
                </AuthContext.Provider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/no grades found for this student/i)).toBeInTheDocument();
        });
    });

    test('handles API errors gracefully', async () => {
        api.getStudentByUserId.mockResolvedValue({ data: { studentId: 1, name: 'Alice' } });
        api.getGradesByStudent.mockRejectedValue(new Error('Failed to fetch grades'));

        render(
            <MemoryRouter>
                <AuthContext.Provider value={{ user: { id: 10, role: 'STUDENT' } }}>
                    <GradesPage />
                </AuthContext.Provider>
            </MemoryRouter>
        );

        await waitFor(() => {
            expect(screen.getByText(/failed to fetch grades/i)).toBeInTheDocument();
        });
    });

    test('lets teachers select students and loads their saved grades', async () => {
        api.getStudents.mockResolvedValue({
            data: [{ studentId: 42, name: 'Jordan' }],
        });
        api.getGradesByStudent.mockResolvedValue({
            data: [{
                gradeId: 10,
                studentId: 42,
                courseId: 1,
                marks: 86,
                score: 86,
            }],
        });

        render(
            <MemoryRouter>
                <AuthContext.Provider value={{ user: { id: 13, role: 'INSTRUCTOR' } }}>
                    <GradesPage />
                </AuthContext.Provider>
            </MemoryRouter>
        );

        await screen.findByRole('option', { name: 'Jordan (ID 42)' });
        fireEvent.change(screen.getByLabelText('View grades for student'), {
            target: { value: '42' },
        });

        await waitFor(() => {
            expect(api.getGradesByStudent).toHaveBeenCalledWith('42');
            expect(api.getGpaSummary).toHaveBeenCalledWith('42');
        });
        expect(await screen.findByText('Test Course')).toBeInTheDocument();
        expect(screen.getByText(/86\s*\/\s*100/)).toBeInTheDocument();
    });

    test('enforces component caps and calculates the final mark live', async () => {
        api.getStudents.mockResolvedValue({
            data: [{ studentId: 42, name: 'Jordan' }],
        });
        api.addGrade.mockResolvedValue({ data: {} });
        api.getGradesByStudent.mockResolvedValue({ data: [] });

        render(
            <MemoryRouter>
                <AuthContext.Provider value={{ user: { id: 13, role: 'INSTRUCTOR' } }}>
                    <GradesPage />
                </AuthContext.Provider>
            </MemoryRouter>
        );

        await screen.findByRole('option', { name: 'Jordan (ID 42)' });
        fireEvent.change(screen.getByLabelText('Student'), {
            target: { value: '42' },
        });
        expect(screen.queryByLabelText('Assignment')).not.toBeInTheDocument();
        fireEvent.change(screen.getByLabelText('Course'), {
            target: { value: '1' },
        });
        fireEvent.change(screen.getByLabelText('Internal Marks'), {
            target: { value: '24' },
        });
        fireEvent.change(screen.getByLabelText('Semester Marks'), {
            target: { value: '45' },
        });
        fireEvent.change(screen.getByLabelText('Assignment Marks'), {
            target: { value: '20' },
        });
        fireEvent.change(screen.getByLabelText('Current Semester Number'), {
            target: { value: '2' },
        });
        expect(screen.getByLabelText('Internal Marks')).toHaveAttribute('max', '30');
        expect(screen.getByLabelText('Semester Marks')).toHaveAttribute('max', '50');
        expect(screen.getByLabelText('Assignment Marks')).toHaveAttribute('max', '20');
        expect(screen.getByLabelText('Final Mark (out of 100)')).toHaveValue(89);
        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Add Grade' })).not.toBeDisabled();
        });
        fireEvent.click(screen.getByRole('button', { name: 'Add Grade' }));

        await waitFor(() => {
            expect(api.addGrade).toHaveBeenCalledWith(expect.objectContaining({
                studentId: 42,
                courseId: 1,
                internalMarks: 24,
                semesterMarks: 45,
                assignmentMarks: 20,
                semester: 2,
            }));
        });
        const payload = api.addGrade.mock.calls[0][0];
        expect(payload).not.toHaveProperty('assignmentId');
        expect(payload).not.toHaveProperty('marks');
        expect(payload).not.toHaveProperty('score');
    });
});
