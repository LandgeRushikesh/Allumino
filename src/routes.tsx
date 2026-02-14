import { Route, Routes } from "react-router-dom";

import PageTitle from "./components/PageTitle";
import ProtectedRoute from "./components/ProtectedRoute";
import PublicRoute from "./components/PublicRoute";
import AdminDashboardPage from "./pages/admin/pages/admindashboard";
import AdminLoginPage from "./pages/auth/page/admin_login_page";
import AdminSignupPage from "./pages/auth/page/admin_signup_page";
import LoginPage from "./pages/auth/page/login_page";
import SignupPage from "./pages/auth/page/singup_page";
import CampaignsPage from "./pages/campaigns/pages/campaigns_page";
import DonationPage from "./pages/campaigns/pages/donation_page";
import EmployersDashboard from "./pages/employers/pages/employers_dashboard";
import EmployersLogin from "./pages/employers/pages/employers_login";
import ErrorPage from "./pages/error/error_page";
import EventPage from "./pages/event/pages/event_page";
import HomePage from "./pages/home/page/home_page";
import JobsPage from "./pages/jobs/pages/jobs_page";
import LatestUpdatesPage from "./pages/latest-updates/pages/latest_updates_page";
import MentorPage from "./pages/mentor/pages/mentor_page";
import MessagingPage from "./pages/messaging/pages/messaging_page";
import NetworkPage from "./pages/network/pages/network_page";
import NotificationsPage from "./pages/notifications/pages/notifications_page";
import ProfilePage from "./pages/profile/pages/profile_page";
import UserProfilePage from "./pages/profile/pages/user_profile_page";
import RecruitersDashboard from "./pages/recruiters/pages/recruiters_dashboard";
import RecruitersLoginPage from "./pages/recruiters/pages/recruiters_login_page";
import SearchResultsPage from "./pages/search/pages/search_results_page";
import StaffDashboard from "./pages/staff/pages/staff_dashboard";
import StaffLoginPage from "./pages/staff/pages/staff_login_page";

const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Routes - Redirect to home if already logged in */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <PageTitle title="Login - Allumino" />
            <LoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/admin/login"
        element={
          <PublicRoute>
            <PageTitle title="Admin Login - Allumino" />
            <AdminLoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute>
            <PageTitle title="Admin Dashboard - Allumino" />
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/signup"
        element={
          <PublicRoute>
            <PageTitle title="Admin Registration - Allumino" />
            <AdminSignupPage />
          </PublicRoute>
        }
      />
      <Route
        path="/staff/login"
        element={
          <PublicRoute>
            <PageTitle title="Staff Login - Allumino" />
            <StaffLoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/recruiters/login"
        element={
          <PublicRoute>
            <PageTitle title="Recruiter Login - Allumino" />
            <RecruitersLoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/employers/login"
        element={
          <PublicRoute>
            <PageTitle title="Employer Login - Allumino" />
            <EmployersLogin />
          </PublicRoute>
        }
      />
      <Route
        path="/signup"
        element={
          <PublicRoute>
            <PageTitle title="Sign Up - Allumino" />
            <SignupPage />
          </PublicRoute>
        }
      />

      {/* Protected Routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <PageTitle title="Home - Allumino" />
            <HomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <PageTitle title="Profile - Allumino" />
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/:prnOrStudentId"
        element={
          <ProtectedRoute>
            <PageTitle title="User Profile - Allumino" />
            <UserProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/search"
        element={
          <ProtectedRoute>
            <PageTitle title="Search Results - Allumino" />
            <SearchResultsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/network"
        element={
          <ProtectedRoute>
            <PageTitle title="My Network - Allumino" />
            <NetworkPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/jobs"
        element={
          <ProtectedRoute>
            <PageTitle title="Jobs - Allumino" />
            <JobsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mentor"
        element={
          <ProtectedRoute>
            <PageTitle title="Mentor - Allumino" />
            <MentorPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/event"
        element={
          <ProtectedRoute>
            <PageTitle title="Events - Allumino" />
            <EventPage />
          </ProtectedRoute>
        }
      />
      
      <Route
        path="/latest-updates"
        element={
          <ProtectedRoute>
            <PageTitle title="Latest Updates - Allumino" />
            <LatestUpdatesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/messaging"
        element={
          <ProtectedRoute>
            <PageTitle title="Messaging - Allumino" />
            <MessagingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <PageTitle title="Notifications - Allumino" />
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/campaigns"
        element={
          <ProtectedRoute>
            <PageTitle title="Funding Campaigns - Allumino" />
            <CampaignsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/campaigns/donate/:campaignId"
        element={
          <ProtectedRoute>
            <PageTitle title="Make a Donation - Allumino" />
            <DonationPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/dashboard"
        element={
          <ProtectedRoute>
            <PageTitle title="Staff Dashboard - Allumino" />
            <StaffDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/recruiters/dashboard"
        element={
          <ProtectedRoute>
            <PageTitle title="Recruiter Dashboard - Allumino" />
            <RecruitersDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/employers/dashboard"
        element={
          <ProtectedRoute>
            <PageTitle title="Employer Dashboard - Allumino" />
            <EmployersDashboard />
          </ProtectedRoute>
        }
      />

      {/* Error Route */}
      <Route
        path="*"
        element={
          <>
            <PageTitle title="Page Not Found - Allumino" />
            <ErrorPage />
          </>
        }
      />
    </Routes>
  );
};

export default AppRoutes;

