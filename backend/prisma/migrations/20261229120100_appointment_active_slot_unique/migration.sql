-- Prevent double-booking at the database level.
-- A partial unique index so cancelled appointments never block a new booking.
CREATE UNIQUE INDEX "Appointment_active_slot_key"
  ON "Appointment" ("doctorId", "date", "time")
  WHERE "status" <> 'CANCELLED';
