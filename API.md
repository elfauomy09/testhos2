# MedCore HMS - API contract (what the front-end expects)

There is **no login** in the front-end: every page opens directly (`index.html` is the dashboard).
Set the base URL in `js/main.js` -> `CONFIG.apiBase`. All JSON is **camelCase**, dates are ISO (`2026-11-20`), times `HH:mm:ss`.
Requests are sent with `credentials: "include"` and the API must allow CORS from the front-end origin.
Errors: any non-2xx response with `{ "message": "text shown to the user" }`.

| Method + path | Body / returns |
|---|---|
| GET `/dashboard/stats` | `{totalPatients, todaysAppointments, activeDoctors, revenueThisMonth}` |
| GET `/dashboard/patients-by-day` | `[{label:"Mon", value:12}]` (last 7 days) |
| GET `/dashboard/activity` | `[{message, time}]` |
| GET `/patients` | `[{patientId, fullName, email, gender, dateOfBirth, bloodType, allergies, isActive}]` |
| GET `/patients/{id}` | one patient (same fields) |
| POST / PUT `/patients[/{id}]` | `{fullName, email, password (create only), gender, dateOfBirth, bloodType, allergies}` |
| DELETE `/patients/{id}` | - |
| GET `/patients/{id}/medical-records` | `[{diagnosis, doctorName, createdAt}]` |
| GET `/patients/{id}/prescriptions` | `[{issuedDate, medications, instructions, status}]` |
| GET `/patients/{id}/appointments` | `[{appointmentDate, startTime, endTime, doctorName, status}]` |
| GET `/doctors` | `[{doctorId, fullName, email, specialization, licenseNumber, price, workingDays, isAvailable}]` |
| POST / PUT `/doctors[/{id}]`, DELETE | `{fullName, email, password (create only), specialization, licenseNumber, price}` |
| POST `/doctors/{id}/schedules` | `{dayOfWeek, startTime, endTime, isAvailable}` |
| GET `/nurses` | `[{nurseId, fullName, email, shift, department, licenseNumber, isActive}]` |
| POST / PUT `/nurses[/{id}]`, DELETE | `{fullName, email, password (create only), shift, department, licenseNumber}` |
| GET `/appointments` | `[{appointmentId, appointmentDate, startTime, endTime, patientName, doctorName, status, notes}]` |
| GET `/appointments?withoutRecord=true` | same, only appointments that have no medical record yet |
| GET `/appointments/booked-days?year=2026&month=11` | `["2026-11-03", ...]` |
| POST `/appointments` | `{patientId, doctorId, appointmentDate, startTime, endTime, notes}` (`endTime` is empty on the patient portal: default it from the doctor's slot length) |
| GET `/medical-records` | `[{medicalRecordId, createdAt, patientName, doctorName, diagnosis}]` |
| POST `/medical-records` | `{appointmentId, symptoms, diagnosis, treatmentPlan}` |
| GET `/prescriptions[?status=Pending]` | `[{prescriptionId, patientName, doctorName, issuedDate, status, instructions, medications}]` |
| POST `/prescriptions` | `{patientId, doctorId, medicationId, quantity, frequency, duration, instructions}` |
| PUT `/prescriptions/{id}/dispense` | sets `Dispensed` and subtracts `StockQuantity` |
| DELETE `/prescriptions/{id}` | - |
| GET `/medications` | `[{medicationId, name, expiryDate, unitPrice, stockQuantity}]` |
| POST / PUT `/medications[/{id}]`, DELETE | `{name, expiryDate, unitPrice, stockQuantity}` |
| GET `/pharmacy/stats` | `{totalMedicines, lowStock, expiringSoon}` |
| GET `/portal/summary?patientId=1` | `{fullName, upcomingAppointments, activePrescriptions}` |
| GET `/portal/appointments?patientId=1` | `[{doctorName, specialization, appointmentDate, startTime}]` |
| GET `/portal/prescriptions?patientId=1` | `[{medications, status}]` |

`page-3-patient-profile.html?id=5` and `page-9-patient-portal.html?id=5` show patient 5 (the id defaults to 1 when missing).
Value lists the pages assume: appointment status `Scheduled | Completed | Cancelled`, prescription status `Pending | Dispensed`, gender `Male | Female`, nurse shift `Morning | Evening | Night`.
"Low stock" is `stockQuantity <= CONFIG.lowStock` (the ERD has no reorder level).
The password in the create forms is only sent on create; the backend must hash it into `Users.PasswordHash`.

## Demo mode (no backend)
`CONFIG.useMock = true` in `js/main.js` makes `api()` answer from the "Demo data" section of the same file. The data lives in the browser (`localStorage` key `mockDb`), is rebuilt every day so the dates stay current, and all numbers come from the same tables.
When the backend is ready: set `useMock` to `false` and delete the "Demo data" section (right before "Start").
