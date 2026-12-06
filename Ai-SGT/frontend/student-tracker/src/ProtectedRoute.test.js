import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from './context/AuthContext';
import ProtectedRoute from './context/ProtectedRoute';

describe('ProtectedRoute', () => {
    test('renders protected page when user is authenticated', () => {
        const mockAuthValue = {
            isAuthenticated: true,
            user: { id: 1, username: 'testuser', role: 'STUDENT' },
            token: 'fake-token',
            loading: false,
        };

        render(
            <MemoryRouter>
                <AuthContext.Provider value={mockAuthValue}>
                    <ProtectedRoute>
                        <div>Protected Content</div>
                    </ProtectedRoute>
                </AuthContext.Provider>
            </MemoryRouter>
        );

        expect(screen.getByText('Protected Content')).toBeInTheDocument();
    });

    test('shows loading spinner while checking authentication', () => {
        const mockAuthValue = {
            isAuthenticated: false,
            user: null,
            token: null,
            loading: true,
        };

        render(
            <MemoryRouter>
                <AuthContext.Provider value={mockAuthValue}>
                    <ProtectedRoute>
                        <div>Protected Content</div>
                    </ProtectedRoute>
                </AuthContext.Provider>
            </MemoryRouter>
        );

        expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    test('redirects to login when user is not authenticated', () => {
        const mockAuthValue = {
            isAuthenticated: false,
            user: null,
            token: null,
            loading: false,
        };

        render(
            <MemoryRouter>
                <AuthContext.Provider value={mockAuthValue}>
                    <ProtectedRoute>
                        <div>Protected Content</div>
                    </ProtectedRoute>
                </AuthContext.Provider>
            </MemoryRouter>
        );

        expect(screen.queryByText('Protected Content')).not.toBeInTheDocument();
    });
});
