# Member report

MEM-01–05 PASS in isolated API/database run: synthetic signup creates USER/ACTIVE/zero points; duplicate nick and phone and invalid required inputs returned 400; login/detail/logout succeeded; PNG profile upload stored a retrievable path; the synthetic coffee shop and empty top users were returned. Profile persistence was confirmed by an isolated database read. Top users source filters ACTIVE and points ≥1, sorts points descending and limits four (`Member.service.ts:77-87`); ordering with multiple distinct users is unverified. See matrix for JPEG follow-up.

Frontend member methods and response bodies match the inspected routes; `member/detail` has no corresponding frontend service method. No private member data or passwords are included in this report.
