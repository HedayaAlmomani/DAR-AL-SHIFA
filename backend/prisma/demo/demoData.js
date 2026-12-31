// Development-only demo data for the Dar Al Shifa platform.
// Every name, email and phone number here is fictional. Emails use the reserved
// .test domain, so nothing can ever be delivered to them. Never load this data
// into a production database (prisma/seed-demo.js refuses to).

export const DEMO_PASSWORDS = {
  admin:   "DemoAdmin#2026",
  doctor:  "DemoDoctor#2026",
  patient: "DemoPatient#2026",
};

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY"];

// Three clinics (tenants). Each owns its admin, doctors and every clinical record.
export const DEMO_CLINICS = [
  {
    slug: "amman-family-health",
    name: "Amman Family Health Center",
    domain: "amman-family.test",
    profile: {
      nameAr: "مركز عمّان لصحة العائلة",
      city: "Amman",
      address: "Al-Madina Al-Munawwara Street, Tla' Al-Ali, Amman",
      addressAr: "شارع المدينة المنورة، تلاع العلي، عمّان",
      phone: "+962 79 000 1001",
      email: "info@amman-family.test",
      description:
        "A family practice for every age: check-ups, children's care, heart health and skin clinics under one roof, with appointments the same week.",
      descriptionAr:
        "عيادة عائلية لجميع الأعمار: فحوصات دورية ورعاية الأطفال وصحة القلب والأمراض الجلدية تحت سقف واحد، مع مواعيد خلال الأسبوع نفسه.",
    },
    admin: { firstName: "Hala", lastName: "Qudah" },
    // Paid monthly; renews in about three weeks.
    subscription: {
      plan: "professional", status: "ACTIVE", billingCycle: "MONTHLY",
      startedDaysAgo: 40, periodStartDaysAgo: 10, periodEndsInDays: 20,
      payment: { amount: 49, method: "CLIQ", ref: "CLQ-20261221-0417" },
    },
    doctors: [
      {
        key: "A1", firstName: "Khaled", lastName: "Mansour", specialisation: "General Practice",
        consultationFee: 20, appointmentDuration: 20, experience: "14 years",
        qualifications: "MBBS, University of Jordan; Jordanian Board of Family Medicine",
        bio: "Family physician focused on preventive care, chronic disease follow-up and clear, practical treatment plans.",
        schedule: [{ days: WEEKDAYS, start: "09:00", end: "14:00" }],
      },
      {
        key: "A2", firstName: "Dina", lastName: "Haddad", specialisation: "Pediatrics",
        consultationFee: 25, appointmentDuration: 30, experience: "11 years",
        qualifications: "MD, Jordan University of Science and Technology; Jordanian Board of Pediatrics",
        bio: "Paediatrician caring for newborns to teenagers, with a special interest in childhood asthma and growth.",
        schedule: [{ days: ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY"], start: "10:00", end: "15:00" }],
      },
      {
        key: "A3", firstName: "Sami", lastName: "Obeidat", specialisation: "Cardiology",
        consultationFee: 40, appointmentDuration: 30, experience: "18 years",
        qualifications: "MD, University of Jordan; Fellowship in Interventional Cardiology",
        bio: "Consultant cardiologist treating hypertension, chest pain and heart rhythm problems.",
        schedule: [{ days: ["SUNDAY", "TUESDAY", "THURSDAY"], start: "16:00", end: "20:00" }],
      },
      {
        key: "A4", firstName: "Reem", lastName: "Tarawneh", specialisation: "Dermatology",
        consultationFee: 35, appointmentDuration: 30, experience: "9 years",
        qualifications: "MD, Mutah University; Jordanian Board of Dermatology",
        bio: "Dermatologist for acne, eczema, hair loss and skin checks, for adults and children.",
        schedule: [{ days: ["SATURDAY", "MONDAY", "WEDNESDAY"], start: "11:00", end: "17:00" }],
      },
    ],
  },
  {
    slug: "irbid-specialty",
    name: "Irbid Specialty Clinics",
    domain: "irbid-specialty.test",
    profile: {
      nameAr: "عيادات إربد التخصصية",
      city: "Irbid",
      address: "University Street, Irbid",
      addressAr: "شارع الجامعة، إربد",
      phone: "+962 79 000 2001",
      email: "info@irbid-specialty.test",
      description:
        "Specialist care for bones and joints, the brain and nerves, and ear, nose and throat problems, near Yarmouk University.",
      descriptionAr:
        "رعاية تخصصية للعظام والمفاصل والدماغ والأعصاب وأمراض الأنف والأذن والحنجرة، بالقرب من جامعة اليرموك.",
    },
    admin: { firstName: "Mahmoud", lastName: "Bataineh" },
    // Enterprise with an agreed limit of 8 doctors, paid yearly.
    subscription: {
      plan: "enterprise", status: "ACTIVE", billingCycle: "YEARLY", doctorLimit: 8,
      startedDaysAgo: 75, periodStartDaysAgo: 60, periodEndsInDays: 305,
      payment: { amount: 1200, method: "BANK_TRANSFER", ref: "AB-TRF-558201" },
    },
    doctors: [
      {
        key: "I1", firstName: "Faris", lastName: "Zoubi", specialisation: "Orthopedics",
        consultationFee: 35, appointmentDuration: 30, experience: "16 years",
        qualifications: "MD, Jordan University of Science and Technology; Jordanian Board of Orthopaedic Surgery",
        bio: "Orthopaedic surgeon for sports injuries, knee and shoulder pain, and fracture follow-up.",
        schedule: [{ days: ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY"], start: "09:00", end: "13:00" }],
      },
      {
        key: "I2", firstName: "Noor", lastName: "Smadi", specialisation: "Neurology",
        consultationFee: 40, appointmentDuration: 30, experience: "12 years",
        qualifications: "MD, Yarmouk University; Jordanian Board of Neurology",
        bio: "Neurologist treating migraines, nerve pain, numbness and sleep-related neurological problems.",
        schedule: [{ days: ["MONDAY", "WEDNESDAY", "THURSDAY"], start: "14:00", end: "19:00" }],
      },
      {
        key: "I3", firstName: "Ahmad", lastName: "Rawashdeh", specialisation: "ENT",
        consultationFee: 30, appointmentDuration: 20, experience: "10 years",
        qualifications: "MD, Jordan University of Science and Technology; Jordanian Board of Otolaryngology",
        bio: "Ear, nose and throat specialist for sinusitis, hearing problems, tonsils and allergies.",
        schedule: [{ days: ["SATURDAY", "SUNDAY", "TUESDAY"], start: "09:00", end: "14:00" }],
      },
    ],
  },
  {
    slug: "zarqa-women-children",
    name: "Zarqa Women & Children Clinic",
    domain: "zarqa-care.test",
    profile: {
      nameAr: "عيادة الزرقاء للمرأة والطفل",
      city: "Zarqa",
      address: "Al-Sa'ada Street, Zarqa",
      addressAr: "شارع السعادة، الزرقاء",
      phone: "+962 79 000 3001",
      email: "info@zarqa-care.test",
      description:
        "Women's health, pregnancy follow-up and children's care, plus eye, mental health and general practice clinics for the whole family.",
      descriptionAr:
        "صحة المرأة ومتابعة الحمل ورعاية الأطفال، إلى جانب عيادات العيون والصحة النفسية والطب العام لجميع أفراد العائلة.",
    },
    admin: { firstName: "Suha", lastName: "Khawaldeh" },
    // Free trial with every seat in use, and a request to start paying yearly.
    subscription: {
      plan: "professional", status: "TRIALING", billingCycle: "MONTHLY",
      startedDaysAgo: 5, trialEndsInDays: 9,
      request: { plan: "professional", billingCycle: "YEARLY", daysAgo: 1, note: "Please send the bank transfer details." },
    },
    doctors: [
      {
        key: "Z1", firstName: "Maha", lastName: "Shdeifat", specialisation: "Gynecology",
        consultationFee: 35, appointmentDuration: 30, experience: "15 years",
        qualifications: "MD, University of Jordan; Jordanian Board of Obstetrics and Gynaecology",
        bio: "Obstetrician-gynaecologist providing prenatal care, routine women's health checks and family planning.",
        schedule: [{ days: ["SUNDAY", "TUESDAY", "THURSDAY"], start: "09:00", end: "13:00" }],
      },
      {
        key: "Z2", firstName: "Tareq", lastName: "Hamdan", specialisation: "Pediatrics",
        consultationFee: 25, appointmentDuration: 20, experience: "8 years",
        qualifications: "MD, Hashemite University; Jordanian Board of Pediatrics",
        bio: "Paediatrician for vaccinations, well-baby visits and common childhood illnesses.",
        schedule: [{ days: ["SATURDAY", "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY"], start: "10:00", end: "14:00" }],
      },
      {
        key: "Z3", firstName: "Laila", lastName: "Abbadi", specialisation: "Ophthalmology",
        consultationFee: 30, appointmentDuration: 30, experience: "13 years",
        qualifications: "MD, University of Jordan; Jordanian Board of Ophthalmology",
        bio: "Ophthalmologist for vision checks, glaucoma screening and children's eye care.",
        schedule: [{ days: ["MONDAY", "THURSDAY"], start: "15:00", end: "19:00" }],
      },
      {
        key: "Z4", firstName: "Basel", lastName: "Khatib", specialisation: "General Practice",
        consultationFee: 18, appointmentDuration: 20, experience: "7 years",
        qualifications: "MBBS, Hashemite University",
        bio: "General practitioner for everyday illnesses, check-ups and referrals within the clinic.",
        schedule: [{ days: WEEKDAYS, start: "08:00", end: "14:00" }],
      },
      {
        key: "Z5", firstName: "Ruba", lastName: "Nsour", specialisation: "Psychiatry",
        consultationFee: 45, appointmentDuration: 30, experience: "10 years",
        qualifications: "MD, Jordan University of Science and Technology; Jordanian Board of Psychiatry",
        bio: "Psychiatrist helping adults with anxiety, low mood, stress and sleep difficulties.",
        schedule: [{ days: ["TUESDAY", "WEDNESDAY"], start: "16:00", end: "20:00" }],
      },
    ],
  },
];

// Patients are global accounts; their visits below span clinics, but each
// appointment, payment and review is stored under the clinic it belongs to.
// Not every patient visits every clinic (Rania never visits Irbid, Lina never
// visits Zarqa), so each clinic admin's patient list visibly differs.
export const DEMO_PATIENTS = [
  { key: "P1", firstName: "Lina", lastName: "Saleh", dateOfBirth: "1991-04-12", address: "Khalda, Amman" },
  { key: "P2", firstName: "Omar", lastName: "Haddadin", dateOfBirth: "1985-09-03", address: "University Street, Irbid" },
  { key: "P3", firstName: "Rania", lastName: "Odeh", dateOfBirth: "1994-01-27", address: "New Zarqa, Zarqa" },
  { key: "P4", firstName: "Yousef", lastName: "Masri", dateOfBirth: "1978-11-19", address: "Sweifieh, Amman" },
];

export const PATIENT_DOMAIN = "mail.test";

// Visits relative to the day the seed runs. `day` is moved further from today
// until it lands on one of the doctor's working days; `slot` picks the n-th
// bookable slot of that day. Completed visits carry the clinic payment method.
export const DEMO_APPOINTMENTS = [
  // Amman Family Health Center
  { patient: "P1", doctor: "A1", day: -40, slot: 3, status: "COMPLETED", pay: "CASH", reason: "Recurring headaches and tiredness", notes: "Blood tests show mild iron deficiency. Started iron supplements; review in 6 weeks." },
  { patient: "P4", doctor: "A1", day: -25, slot: 1, status: "COMPLETED", pay: "CARD", reason: "Annual check-up", notes: "All vitals normal. Advised fasting lipid profile next visit." },
  { patient: "P4", doctor: "A3", day: -18, slot: 2, status: "COMPLETED", pay: "CARD", reason: "Chest tightness when climbing stairs", notes: "Resting ECG normal. Exercise stress test booked; continue current medication." },
  { patient: "P1", doctor: "A2", day: -9, slot: 2, status: "COMPLETED", pay: "CASH", reason: "Booking for my son (6): fever and cough for three days", notes: "Viral chest infection. Fluids, antipyretics, return if breathing worsens." },
  { patient: "P2", doctor: "A4", day: -12, slot: 4, status: "MISSED", reason: "Acne treatment consultation" },
  { patient: "P4", doctor: "A1", day: 2, slot: 5, status: "CANCELLED", reason: "Prescription renewal", rejectionReason: "Dr. Mansour is away at a medical conference that day. Please book another date." },
  { patient: "P3", doctor: "A4", day: 3, slot: 1, status: "PENDING", reason: "Eczema flare-up on both hands" },
  { patient: "P1", doctor: "A3", day: 6, slot: 0, status: "CONFIRMED", reason: "Follow-up on home blood pressure readings" },

  // Irbid Specialty Clinics
  { patient: "P2", doctor: "I1", day: -30, slot: 2, status: "COMPLETED", pay: "CASH", reason: "Knee pain after playing football", notes: "Mild medial meniscus strain. Physiotherapy twice weekly for four weeks." },
  { patient: "P1", doctor: "I2", day: -21, slot: 3, status: "COMPLETED", pay: "CARD", reason: "Numbness and tingling in fingers", notes: "Signs of early carpal tunnel syndrome. Night splint; nerve conduction study if no improvement." },
  { patient: "P2", doctor: "I3", day: -7, slot: 1, status: "COMPLETED", pay: "CASH", reason: "Blocked nose and sinus pressure for weeks", notes: "Chronic sinusitis. Nasal steroid spray and saline rinses for 8 weeks." },
  { patient: "P4", doctor: "I3", day: -14, slot: 4, status: "COMPLETED", pay: "CARD", reason: "Hearing check", notes: "Earwax impaction removed; hearing normal afterwards." },
  { patient: "P2", doctor: "I1", day: 4, slot: 1, status: "CONFIRMED", reason: "Physiotherapy progress review" },
  { patient: "P2", doctor: "I2", day: 8, slot: 2, status: "PENDING", reason: "Frequent migraine episodes" },

  // Zarqa Women & Children Clinic
  { patient: "P3", doctor: "Z1", day: -35, slot: 2, status: "COMPLETED", pay: "CARD", reason: "Annual women's health check", notes: "Routine exam normal. Pap smear sent; results in two weeks." },
  { patient: "P3", doctor: "Z2", day: -16, slot: 3, status: "COMPLETED", pay: "CASH", reason: "Booking for my daughter (2): routine vaccinations", notes: "MMR booster given. Growth on the 60th percentile." },
  { patient: "P3", doctor: "Z4", day: -4, slot: 6, status: "COMPLETED", pay: "CASH", reason: "Sore throat and fever", notes: "Bacterial tonsillitis. Five-day course of antibiotics." },
  { patient: "P4", doctor: "Z5", day: -11, slot: 1, status: "COMPLETED", pay: "CARD", reason: "Trouble sleeping and work stress", notes: "Sleep hygiene plan and short course of CBT techniques. Follow-up in one month." },
  { patient: "P4", doctor: "Z3", day: -20, slot: 2, status: "CANCELLED", reason: "Blurred vision when reading" },
  { patient: "P2", doctor: "Z4", day: 1, slot: 2, status: "CONFIRMED", reason: "Flu symptoms and body aches" },
  { patient: "P4", doctor: "Z3", day: 5, slot: 3, status: "PENDING", reason: "Eye pressure check" },
  { patient: "P3", doctor: "Z1", day: 10, slot: 1, status: "CONFIRMED", reason: "Follow-up to discuss test results" },
];

// One review per (patient, doctor), only where that patient has a completed
// visit with the doctor, as the app itself requires.
export const DEMO_REVIEWS = [
  { patient: "P1", doctor: "A1", rating: 5, daysAfter: 1, comment: "Dr. Khaled listened carefully and explained my blood results clearly. I felt much better within a few weeks." },
  { patient: "P4", doctor: "A1", rating: 4, daysAfter: 2, comment: "Thorough check-up and good advice. The clinic was busy, so I waited about 15 minutes past my time." },
  { patient: "P4", doctor: "A3", rating: 5, daysAfter: 1, comment: "Very professional. He took my symptoms seriously and arranged the stress test the same week." },
  { patient: "P1", doctor: "A2", rating: 5, daysAfter: 1, comment: "الدكتورة دينا كانت لطيفة جداً مع ابني وشرحت لنا كل شيء بوضوح. أنصح بها بشدة." },
  { patient: "P2", doctor: "I1", rating: 4, daysAfter: 3, comment: "Clear diagnosis and a sensible physio plan. My knee is already improving." },
  { patient: "P1", doctor: "I2", rating: 3, daysAfter: 2, comment: "Knowledgeable doctor, but the appointment started 40 minutes late and felt a little rushed." },
  { patient: "P2", doctor: "I3", rating: 5, daysAfter: 1, comment: "Finally sorted out my sinus problem. Friendly, and the instructions were easy to follow." },
  { patient: "P3", doctor: "Z1", rating: 5, daysAfter: 2, comment: "Calm, respectful and reassuring. I always feel comfortable asking questions." },
  { patient: "P3", doctor: "Z2", rating: 5, daysAfter: 1, comment: "دكتور طارق صبور جداً مع الأطفال، وابنتي لم تبكِ أثناء التطعيم!" },
  { patient: "P3", doctor: "Z4", rating: 4, daysAfter: 1, comment: "Quick visit and the medication worked within two days." },
  { patient: "P4", doctor: "Z5", rating: 5, daysAfter: 4, comment: "Dr. Ruba made me feel heard. Practical advice that has really helped my sleep." },
];

// Fictional phone numbers, stored in the same digits-only format the sign-up form uses.
export const demoPhone = (n) => `96279000${String(n).padStart(4, "0")}`;

export const doctorEmail = (clinic, d) => `${d.firstName}.${d.lastName}@${clinic.domain}`.toLowerCase();
export const adminEmail = (clinic) => `admin@${clinic.domain}`;
export const patientEmail = (p) => `${p.firstName}.${p.lastName}@${PATIENT_DOMAIN}`.toLowerCase();
