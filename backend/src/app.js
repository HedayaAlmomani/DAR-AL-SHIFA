import express              from "express";
import cors                 from "cors";
import helmet               from "helmet";
import swaggerUi            from "swagger-ui-express";
import { swaggerSpec }      from "./swagger.js";
import authRoutes           from "./routes/auth.routes.js";
import doctorRoutes         from "./routes/doctor.routes.js";
import doctorProtectedRoutes from "./routes/doctor.protected.routes.js";
import doctorPublicRoutes   from "./routes/doctor.public.routes.js";
import clinicPublicRoutes   from "./routes/clinic.public.routes.js";
import specialtyPublicRoutes from "./routes/specialty.public.routes.js";
import adminRoutes          from "./routes/admin.routes.js";
import patientProtectedRoutes from "./routes/patient.protected.routes.js";
import appointmentRoutes    from "./routes/appointment.routes.js";
import doctorAppointmentRoutes from "./routes/doctor.appointment.routes.js";
import doctorScheduleRoutes from "./routes/doctor.schedule.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import symptomRoutes from "./routes/symptom.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import subscriptionRoutes from "./routes/subscription.routes.js";
import planPublicRoutes from "./routes/plan.public.routes.js";
import clinicAccessRoutes from "./routes/clinicAccess.routes.js";
import prisma from "./lib/prisma.js";
import { logger } from "./lib/logger.js";
import { notFound, errorHandler } from "./middlewares/error.middleware.js";


const app = express();

// Security headers. CSP is disabled because this process also serves the
// bundled Swagger UI (inline assets); the SPA is served separately.
app.use(helmet({ contentSecurityPolicy: false }));

// Explicit CORS allowlist. Extra origins can be added via CORS_ORIGINS
// (comma-separated). A disallowed origin is simply not granted CORS headers
// (callback(null, false)) rather than throwing a 500.
const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:5175",
  "https://medicarelk.vercel.app",
  "https://doctor-appointment-booking-manageme.vercel.app",
  "https://doctor-appointment-booki-git-cdacf1-kaveeshaekanayakes-projects.vercel.app",
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",").map((o) => o.trim()).filter(Boolean) : []),
];

app.use(cors({
  origin: (origin, callback) => {
    // Non-browser requests (curl, server-to-server) have no Origin header.
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true
}));

app.use(express.json());

// Health check: verifies the process is up and the database is reachable.
// Used by load balancers / uptime monitors and for local smoke tests.
app.get(["/health", "/api/health"], async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: "ok", db: "up", uptime: Math.round(process.uptime()) });
  } catch (err) {
    logger.error("Health check failed", err);
    res.status(503).json({ status: "error", db: "down" });
  }
});

// Swagger UI
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customSiteTitle: "DAMS API Docs",
  customCss: ".swagger-ui .topbar { display: none }",
}));

// Auth routes
app.use("/api/auth",        authRoutes);
app.use("/api/auth/doctor", doctorRoutes);

// Doctor protected routes
app.use("/api/doctor",  doctorProtectedRoutes);

// Public doctor routes
app.use("/api/doctors", doctorPublicRoutes);
app.use("/api/clinics", clinicPublicRoutes);
app.use("/api/specialties", specialtyPublicRoutes);

// Admin routes
app.use("/api/admin", adminRoutes);
app.use("/api/admin", subscriptionRoutes);
app.use("/api/plans", planPublicRoutes);
app.use("/api/clinic-access", clinicAccessRoutes);

app.use("/api/patient",      patientProtectedRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/doctor",       doctorAppointmentRoutes);
app.use("/api/doctor", doctorScheduleRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/symptom-checker", symptomRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/reviews", reviewRoutes);

// 404 for unmatched routes, then the centralized error handler. These MUST be
// last so they see everything the routers above did not handle.
app.use(notFound);
app.use(errorHandler);


export default app;