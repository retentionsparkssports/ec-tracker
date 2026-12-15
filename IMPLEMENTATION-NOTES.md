# EC Tracker: Trial & Results MySQL integration

## Changed files
- `backend/src/routes/trials.ts` (new): authenticated endpoint `GET /api/trials`.
- `backend/src/server.ts`: mounts `/api/trials`.
- `src/services/trialsApiService.ts` (new): authenticated frontend API client.
- `src/App.tsx`: removes runtime mock dataset usage; loads trial records from API.

## Data rules implemented
- Backend resolves the EC name from the verified JWT account (`ec_accounts`); frontend cannot request another EC's records.
- Only `ec_visits.is_active = 1` rows with a `ClassDate` are considered.
- Excludes `is_cancelled = 1` and `Status = 'Cancelled'`.
- Blank `is_show_up` -> Upcoming Trials (including overdue schedules).
- `is_show_up` = Hadir/Tidak Hadir -> Trial Results.
- `is_paid` Sudah/Paid/1 -> Paid; Belum/Not Paid/0 -> Not Paid; blank/unknown -> null.
- Existing filter, card, countdown, WhatsApp, and local follow-up-history UI logic is preserved.

## Apply
Overlay these files onto the existing project, preserving all other files. Restart the backend so Express loads the new route. Vite should hot-reload the frontend; if not, restart its existing process.

Backend route: `GET http://localhost:4000/api/trials` (requires `Authorization: Bearer <JWT>`).
