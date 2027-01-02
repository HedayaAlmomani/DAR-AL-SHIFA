import { lazy } from 'react';

// Every page is loaded on demand so each role only downloads what it uses.
export const Pages = {
  // Public site
  Home: lazy(() => import('../pages/public/HomePage')),
  About: lazy(() => import('../pages/public/AboutPage')),
  Contact: lazy(() => import('../pages/public/ContactPage')),
  Clinics: lazy(() => import('../pages/public/ClinicsPage')),
  ClinicDetails: lazy(() => import('../pages/public/ClinicDetailsPage')),
  Doctors: lazy(() => import('../pages/public/DoctorsPage')),
  DoctorPublicProfile: lazy(() => import('../pages/public/DoctorPublicProfilePage')),
  SymptomChecker: lazy(() => import('../pages/public/SymptomCheckerPage')),
  // Sign-in and password reset
  Login: lazy(() => import('../pages/auth/LoginPage')),
  Register: lazy(() => import('../pages/auth/RegisterPage')),
  DoctorRegistration: lazy(() => import('../pages/auth/DoctorRegistrationPage')),
  ClinicRegistration: lazy(() => import('../pages/auth/ClinicRegistrationPage')),
  AdminLogin: lazy(() => import('../pages/auth/AdminLoginPage')),
  ForgotPassword: lazy(() => import('../pages/auth/ForgotPasswordPage')),
  ResetLinkSent: lazy(() => import('../pages/auth/ResetLinkSentPage')),
  ResetPassword: lazy(() => import('../pages/auth/ResetPasswordPage')),
  PasswordUpdated: lazy(() => import('../pages/auth/PasswordUpdatedPage')),
  // Patient
  PatientDashboard: lazy(() => import('../pages/patient/PatientDashboardPage')),
  MyAppointments: lazy(() => import('../pages/patient/MyAppointmentsPage')),
  AppointmentHistory: lazy(() => import('../pages/patient/AppointmentHistoryPage')),
  AppointmentBooking: lazy(() => import('../pages/patient/AppointmentBookingPage')),
  AppointmentReview: lazy(() => import('../pages/patient/AppointmentReviewPage')),
  AppointmentConfirmation: lazy(() => import('../pages/patient/AppointmentConfirmationPage')),
  Payment: lazy(() => import('../pages/patient/PaymentPage')),
  Billing: lazy(() => import('../pages/patient/BillingPage')),
  Invoice: lazy(() => import('../pages/patient/InvoicePage')),
  PaymentHistory: lazy(() => import('../pages/patient/PaymentHistoryPage')),
  // Patient account
  PatientProfile: lazy(() => import('../pages/account/PatientProfilePage')),
  DeleteAccount: lazy(() => import('../pages/account/DeleteAccountPage')),
  // Doctor
  DoctorDashboard: lazy(() => import('../pages/doctor/DoctorDashboardPage')),
  DoctorProfile: lazy(() => import('../pages/doctor/DoctorProfilePage')),
  DoctorAvailability: lazy(() => import('../pages/doctor/DoctorAvailabilityPage')),
  DoctorAppointments: lazy(() => import('../pages/doctor/DoctorAppointmentsPage')),
  MySchedule: lazy(() => import('../pages/doctor/MySchedulePage')),
  DoctorEarnings: lazy(() => import('../pages/doctor/DoctorEarningsPage')),
  // Admin
  AdminDashboard: lazy(() => import('../pages/admin/AdminDashboardPage')),
  AdminAppointments: lazy(() => import('../pages/admin/AdminAppointmentsPage')),
  DoctorManagement: lazy(() => import('../pages/admin/DoctorManagementPage')),
  PatientManagement: lazy(() => import('../pages/admin/PatientManagementPage')),
  AuditLogs: lazy(() => import('../pages/admin/AuditLogsPage')),
  SpecialtyManagement: lazy(() => import('../pages/admin/SpecialtyManagementPage')),
  Subscription: lazy(() => import('../pages/admin/SubscriptionPage')),
  PlanManagement: lazy(() => import('../pages/admin/PlanManagementPage')),
  ClinicManagement: lazy(() => import('../pages/admin/ClinicManagementPage')),
  // Shared
  Settings: lazy(() => import('../pages/shared/SettingsPage')),
  NotFound: lazy(() => import('../pages/shared/NotFoundPage')),
};
