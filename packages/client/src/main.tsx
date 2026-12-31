import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { ErrorBoundary } from './components/error-boundary';
import { LanguageRoot } from './components/language-root';
import { PageTransition } from './components/page-transition';
import { AdminRoute } from './components/protected-route';
import { ProtectedLayout } from './components/protected-layout';
import { ToastProvider } from './components/ui/toast-provider';
import './index.css';
import { AdminUsersPage } from './pages/admin-users-page';
import { BookDetailPage } from './pages/book-detail-page';
import { BooksPage } from './pages/books-page';
import { DateSurveyDetailPage } from './pages/date-survey-detail-page';
import { AdminExportPage } from './pages/admin-export-page';
import { DashboardPage } from './pages/dashboard-page';
import { LoginPage } from './pages/login-page';
import { ManagePage } from './pages/manage-page';
import { MeetingDetailPage } from './pages/meeting-detail-page';
import { NotFoundPage } from './pages/not-found-page';
import { ReviewListPage } from './pages/review-list-page';
import { ReviewPage } from './pages/review-page';
import { SettingsPage } from './pages/settings-page';
import { SuggestionPage } from './pages/suggestion-page';
import { SuggestionsPage } from './pages/suggestions-page';
import { SurveyDetailPage } from './pages/survey-detail-page';
import { OrderPage } from './pages/order-page';
import { StartOrderPage } from './pages/start-order-page';
import { PlanMeetingPage } from './pages/plan-meeting-page';
import { ResetPasswordPage } from './pages/reset-password-page';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <LanguageRoot>
          <BrowserRouter>
            <ErrorBoundary>
              <Routes>
                <Route
                  path="/login"
                  element={
                    <PageTransition>
                      <LoginPage />
                    </PageTransition>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <PageTransition>
                      <ResetPasswordPage />
                    </PageTransition>
                  }
                />
                <Route element={<ProtectedLayout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/books" element={<BooksPage />} />
                  <Route path="/books/:id" element={<BookDetailPage />} />
                  <Route path="/surveys/:id" element={<SurveyDetailPage />} />
                  <Route path="/meetings/:id" element={<MeetingDetailPage />} />
                  <Route
                    path="/date-surveys/:id"
                    element={<DateSurveyDetailPage />}
                  />
                  <Route path="/orders/new" element={<StartOrderPage />} />
                  <Route path="/orders/:id" element={<OrderPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/suggestions" element={<SuggestionsPage />} />
                  <Route path="/suggestions/new" element={<SuggestionPage />} />
                  <Route path="/suggestions/:id" element={<SuggestionPage />} />
                  {/* Pages that no longer exist, in case someone saved a link. */}
                  {['/wishlist', '/surveys', '/meetings', '/stats'].map(
                    (path) => (
                      <Route
                        element={<Navigate replace to="/" />}
                        key={path}
                        path={path}
                      />
                    ),
                  )}
                  <Route element={<AdminRoute />}>
                    <Route path="/manage" element={<ManagePage />} />
                    <Route
                      path="/manage/meetings/new"
                      element={<PlanMeetingPage />}
                    />
                    <Route
                      path="/manage/suggestions"
                      element={<ReviewListPage />}
                    />
                    <Route
                      path="/manage/suggestions/:id"
                      element={<ReviewPage />}
                    />
                    <Route path="/admin/users" element={<AdminUsersPage />} />
                    <Route path="/admin/export" element={<AdminExportPage />} />
                  </Route>
                </Route>
                <Route
                  path="*"
                  element={
                    <PageTransition>
                      <NotFoundPage />
                    </PageTransition>
                  }
                />
              </Routes>
            </ErrorBoundary>
          </BrowserRouter>
        </LanguageRoot>
      </ToastProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
