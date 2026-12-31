import jwt from "jsonwebtoken";

// The token and user object an admin gets on sign-in. Shared by POST
// /api/admin/login and clinic registration (which signs the new owner in).
export const issueAdminSession = (admin) => {
  const token = jwt.sign(
    {
      id:           admin.id,
      email:        admin.email,
      role:         "admin",
      tv:           admin.tokenVersion,
      clinicId:     admin.clinicId ?? null,
      isSuperAdmin: admin.isSuperAdmin === true,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
  return {
    token,
    admin: {
      id:           admin.id,
      email:        admin.email,
      firstName:    admin.firstName,
      lastName:     admin.lastName,
      role:         "admin",
      clinicId:     admin.clinicId ?? null,
      isSuperAdmin: admin.isSuperAdmin === true,
    },
  };
};
