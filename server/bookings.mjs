import { randomUUID } from 'node:crypto';
import { allocateBooking, allocateBookingGroup, bikeTariffs, bookingChanges, configureCatalog, fleetInventory, publicBooking, rentalTimeOptions, repairChange, replacementBikes, rescheduleBooking, rideExtension, routeCatalog, sameBooking, staffBooking, stationAvailability, stationById, stationStockNow, swapBookingBike, validateRequestKey } from '../web/assets/rentals.js';
import { demoCatalog } from '../web/assets/demo-catalog.js';
import { transaction } from './db.mjs';
import { checked, HttpError, json, readJson } from './http.mjs';
import { readBikeReport, readReportAssignment, readReportedRepair, readReportHistory, reportAssignment,
  reportPageSize, requireReportWork, staffReportRecord } from '../web/assets/bike-report-data.js';
import { mileageCorrection, readMileageCorrection } from '../web/assets/mileage-correction.js';
import { bikeTransfer, movedCatalog, readBikeTransfer } from '../web/assets/bike-transfer-data.js';
import { bikeRegistration, readBikeRegistration, registeredCatalog, registrationResult } from '../web/assets/bike-registration-data.js';
import { readStationChange, staffStationRecords, stationChange, updatedStationCatalog } from '../web/assets/station-management-data.js';
import { pausedCatalog, readStationPause, stationPauseChange } from '../web/assets/station-pause-data.js';
import { changeSimulation, readSimulationCommand, simulationCourse } from '../web/assets/ride-simulation.js';
import { bookingGroupResult, maxGroupSize, readBookingGroup, sameBookingGroup } from '../web/assets/booking-group-data.js';
import { readBikeSwap, sameBikeSwap } from '../web/assets/booking-bike-swap-data.js';
import { emailAddress } from '../web/assets/credentials.js';

export function bookingsApi(db, requireUser, baseCatalog = demoCatalog) {
  transaction(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS booking_groups (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), request_key TEXT NOT NULL,
        station_id TEXT NOT NULL, type TEXT NOT NULL, hours INTEGER NOT NULL, starts_at INTEGER NOT NULL,
        quantity INTEGER NOT NULL CHECK(quantity BETWEEN 2 AND ${maxGroupSize}), UNIQUE(user_id, request_key)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), request_key TEXT NOT NULL,
        station_id TEXT NOT NULL, type TEXT NOT NULL, bike_id TEXT NOT NULL,
        starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, hours INTEGER NOT NULL, total INTEGER NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('booked', 'picked_up', 'returned', 'cancelled')),
        picked_up_at INTEGER, returned_at INTEGER, distance_meters INTEGER, starts_now INTEGER NOT NULL DEFAULT 0,
        group_id TEXT REFERENCES booking_groups(id),
        UNIQUE (user_id, request_key)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS live_bookings ON bookings(ends_at) WHERE status IN ('booked', 'picked_up');
      CREATE INDEX IF NOT EXISTS active_rides_by_user ON bookings(user_id, ends_at) WHERE status = 'picked_up';
      CREATE TABLE IF NOT EXISTS booking_bike_swaps (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL UNIQUE,
        booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE, from_bike TEXT NOT NULL, to_bike TEXT NOT NULL,
        starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, reason TEXT NOT NULL CHECK(length(reason) <= 240),
        staff_id TEXT NOT NULL, staff_name TEXT NOT NULL, changed_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS booking_bike_swaps_by_booking ON booking_bike_swaps(booking_id, seq DESC);
      CREATE TABLE IF NOT EXISTS booking_simulations (
        booking_id TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
        session TEXT NOT NULL CHECK(json_valid(session))
      ) STRICT;
      CREATE TABLE IF NOT EXISTS bike_repairs (
        bike_id TEXT PRIMARY KEY, since INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '' CHECK(length(note) <= 240)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS bike_repair_history (
        bike_id TEXT NOT NULL, since INTEGER NOT NULL, note TEXT NOT NULL,
        returned_at INTEGER NOT NULL CHECK(returned_at >= since)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS bike_repair_history_by_bike ON bike_repair_history(bike_id, since DESC);
      CREATE TABLE IF NOT EXISTS bike_reports (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
        bike_id TEXT NOT NULL, booking_id TEXT REFERENCES bookings(id),
        reason TEXT NOT NULL CHECK(reason IN ('brakes','tires','drivetrain','electric','other')),
        note TEXT NOT NULL CHECK(length(note) <= 240),
        created_at INTEGER NOT NULL, closed_at INTEGER CHECK(closed_at >= created_at)
      ) STRICT;
      CREATE UNIQUE INDEX IF NOT EXISTS open_bike_report_by_rider ON bike_reports(user_id, bike_id) WHERE closed_at IS NULL;
      CREATE INDEX IF NOT EXISTS bike_reports_by_bike ON bike_reports(bike_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS bike_reports_rider_history ON bike_reports(user_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS bike_reports_recent ON bike_reports(created_at DESC, id DESC);
      CREATE TABLE IF NOT EXISTS mileage_corrections (
        id TEXT PRIMARY KEY, booking_id TEXT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        previous_meters INTEGER, meters INTEGER, reason TEXT NOT NULL, changed_at INTEGER NOT NULL,
        staff_id TEXT NOT NULL, staff_name TEXT NOT NULL,
        CHECK (previous_meters IS NOT meters), CHECK (length(reason) BETWEEN 1 AND 240)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS mileage_corrections_by_booking ON mileage_corrections(booking_id, changed_at DESC);
      CREATE TABLE IF NOT EXISTS bike_transfers (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, bike_id TEXT NOT NULL,
        station_from TEXT NOT NULL, station_to TEXT NOT NULL, moved_at INTEGER NOT NULL,
        staff_id TEXT NOT NULL, staff_name TEXT NOT NULL, CHECK (station_from <> station_to)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS bike_transfers_by_bike ON bike_transfers(bike_id, seq DESC);
      CREATE TABLE IF NOT EXISTS bike_additions (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, bike_id TEXT NOT NULL UNIQUE, request_id TEXT NOT NULL UNIQUE,
        station_id TEXT NOT NULL, type_id TEXT NOT NULL, registered_at INTEGER NOT NULL,
        staff_id TEXT NOT NULL, staff_name TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS station_changes (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL UNIQUE, station_id TEXT NOT NULL,
        action TEXT NOT NULL CHECK(action IN ('add', 'edit')), name TEXT NOT NULL, area TEXT NOT NULL,
        lat REAL NOT NULL CHECK(lat BETWEEN -90 AND 90), lon REAL NOT NULL CHECK(lon BETWEEN -180 AND 180),
        meeting_note TEXT CHECK(length(meeting_note) <= 240),
        changed_at INTEGER NOT NULL, staff_id TEXT NOT NULL, staff_name TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS station_changes_by_station ON station_changes(station_id, seq DESC);
      CREATE TABLE IF NOT EXISTS station_pause_events (
        seq INTEGER PRIMARY KEY AUTOINCREMENT, request_id TEXT NOT NULL UNIQUE, station_id TEXT NOT NULL,
        action TEXT NOT NULL CHECK(action IN ('pause','resume')), minutes INTEGER NOT NULL, reason TEXT NOT NULL,
        until_at INTEGER, changed_at INTEGER NOT NULL, staff_id TEXT NOT NULL, staff_name TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS station_pauses_by_station ON station_pause_events(station_id, seq DESC);
    `);
    const bookingColumns = db.prepare('PRAGMA table_info(bookings)').all();
    if (!bookingColumns.some(column => column.name === 'group_id')) db.exec('ALTER TABLE bookings ADD COLUMN group_id TEXT REFERENCES booking_groups(id)');
    db.exec('CREATE INDEX IF NOT EXISTS bookings_by_group ON bookings(group_id) WHERE group_id IS NOT NULL');
    const stationColumns = db.prepare('PRAGMA table_info(station_changes)').all();
    if (!stationColumns.some(column => column.name === 'meeting_note')) {
      db.exec('ALTER TABLE station_changes ADD COLUMN meeting_note TEXT CHECK(length(meeting_note) <= 240)');
    }
    for (const table of ['bike_repairs', 'bike_repair_history']) {
      const columns = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name));
      for (const column of ['sent_by', 'returned_by']) {
        if (!columns.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT`);
      }
    }
    db.exec(`
      DROP TRIGGER IF EXISTS archive_bike_repair;
      CREATE TRIGGER IF NOT EXISTS archive_bike_repair_with_staff AFTER DELETE ON bike_repairs BEGIN
        INSERT INTO bike_repair_history (bike_id, since, note, returned_at, sent_by, returned_by)
        VALUES (OLD.bike_id, OLD.since, OLD.note, max(OLD.since, CAST(round(unixepoch('subsec') * 1000) AS INTEGER)),
          OLD.sent_by, OLD.returned_by);
      END;
    `);
    const columns = new Set(db.prepare('PRAGMA table_info(bookings)').all().map(({ name }) => name));
    for (const column of ['picked_up_at', 'returned_at', 'distance_meters']) {
      if (!columns.has(column)) db.exec(`ALTER TABLE bookings ADD COLUMN ${column} INTEGER`);
    }
    if (!columns.has('starts_now')) db.exec('ALTER TABLE bookings ADD COLUMN starts_now INTEGER NOT NULL DEFAULT 0');
    const reportColumns = new Set(db.prepare('PRAGMA table_info(bike_reports)').all().map(column => column.name));
    if (!reportColumns.has('repair_started_at')) {
      db.exec(`ALTER TABLE bike_reports ADD COLUMN repair_started_at INTEGER
        CHECK(repair_started_at IS NULL OR (closed_at IS NOT NULL AND closed_at >= repair_started_at))`);
    }
    for (const [column, type] of Object.entries({ assigned_at: 'INTEGER', assigned_to: 'TEXT', assigned_name: 'TEXT',
      assignment_revision: 'TEXT', assignment_actor: 'TEXT', assignment_action: 'TEXT' })) {
      if (!reportColumns.has(column)) db.exec(`ALTER TABLE bike_reports ADD COLUMN ${column} ${type}`);
    }
    db.exec('CREATE INDEX IF NOT EXISTS open_reports_by_staff ON bike_reports(assigned_to, created_at DESC, id DESC) WHERE closed_at IS NULL');
  });
  const fields = `bookings.id, user_id AS userId, request_key AS requestKey, station_id AS stationId, type, bike_id AS bikeId,
    starts_at AS startsAt, ends_at AS endsAt, hours, total, status,
    picked_up_at AS pickedUpAt, returned_at AS returnedAt, distance_meters AS distanceMeters, starts_now AS startsNow, group_id AS groupId`;
  const byId = db.prepare('SELECT ' + fields + ' FROM bookings WHERE id = ?');
  const byKey = db.prepare('SELECT ' + fields + ' FROM bookings WHERE user_id = ? AND request_key = ?');
  const byUser = db.prepare('SELECT ' + fields + ' FROM bookings WHERE user_id = ? ORDER BY starts_at DESC');
  const ridesByUser = db.prepare('SELECT ' + fields + " FROM bookings WHERE user_id = ? AND status = 'picked_up' ORDER BY ends_at");
  const currentByUser = db.prepare('SELECT ' + fields + ` FROM bookings WHERE user_id = ?
    AND (status = 'picked_up' OR (status = 'booked' AND ends_at > ?)) ORDER BY starts_at`);
  const groupFields = 'SELECT id, station_id AS stationId, type, hours, starts_at AS startsAt, quantity FROM booking_groups';
  const groupById = db.prepare(groupFields + ' WHERE user_id = ? AND id = ?');
  const groupByKey = db.prepare(groupFields + ' WHERE user_id = ? AND request_key = ?');
  const groupBookings = db.prepare('SELECT ' + fields + ' FROM bookings WHERE group_id = ? AND user_id = ? ORDER BY bike_id, id');
  const insertGroup = db.prepare('INSERT INTO booking_groups (id,user_id,request_key,station_id,type,hours,starts_at,quantity) VALUES (?,?,?,?,?,?,?,?)');
  const readSimulation = db.prepare('SELECT session FROM booking_simulations WHERE booking_id = ?');
  const saveSimulation = db.prepare(`INSERT INTO booking_simulations (booking_id,session) VALUES (?,?)
    ON CONFLICT(booking_id) DO UPDATE SET session = excluded.session`);
  const staffFields = `SELECT ${fields}, users.name AS riderName, users.email AS riderEmail
    FROM bookings LEFT JOIN users ON users.id = bookings.user_id`;
  const staffList = db.prepare(staffFields + ' ORDER BY starts_at DESC');
  const staffMatchesByEmail = db.prepare(`SELECT ${fields} FROM bookings INNER JOIN users ON users.id = bookings.user_id
    WHERE users.email = ? AND (status = 'picked_up' OR (status = 'booked' AND ends_at > ?))
    ORDER BY status = 'picked_up' DESC, starts_at, bookings.id`);
  const staffByBike = db.prepare(staffFields + ' WHERE bike_id = ? ORDER BY starts_at DESC');
  const riderContact = db.prepare(`SELECT users.name AS riderName, users.email AS riderEmail
    FROM bookings LEFT JOIN users ON users.id = bookings.user_id WHERE bookings.id = ?`);
  const staffActive = db.prepare('SELECT ' + fields + ` FROM bookings
    WHERE (status = 'picked_up' OR (status = 'booked' AND ends_at > ?)) AND (? IS NULL OR bike_id = ?)
    ORDER BY starts_at DESC`);
  const staffReport = db.prepare('SELECT ' + fields + ` FROM bookings
    WHERE (starts_at >= ? OR returned_at >= ?) AND (? IS NULL OR bike_id = ?) ORDER BY starts_at DESC`);
  const active = db.prepare('SELECT ' + fields + " FROM bookings WHERE status = 'picked_up' OR (status = 'booked' AND ends_at > ?)");
  const repairs = db.prepare('SELECT bike_id AS bikeId, since, note FROM bike_repairs');
  const repairMap = () => new Map(repairs.all().map(row => [row.bikeId, row]));
  const recordRepair = db.prepare('INSERT INTO bike_repairs (bike_id, since, note, sent_by) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING');
  const recordReturnStaff = db.prepare('UPDATE bike_repairs SET returned_by = ? WHERE bike_id = ?');
  const endRepair = db.prepare('DELETE FROM bike_repairs WHERE bike_id = ?');
  const historyByBike = db.prepare(`
    SELECT since, note, NULL AS returnedAt, sent_by AS sentBy, NULL AS returnedBy FROM bike_repairs WHERE bike_id = :bike
    UNION ALL
    SELECT since, note, returned_at AS returnedAt, sent_by AS sentBy, returned_by AS returnedBy FROM bike_repair_history WHERE bike_id = :bike
    ORDER BY since DESC, returnedAt DESC NULLS FIRST
  `);
  const insert = db.prepare(`
    INSERT INTO bookings (id, user_id, request_key, station_id, type, bike_id, starts_at, ends_at, hours, total, starts_now, status, picked_up_at, group_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  function insertBooking(slot, userId, requestKey, groupId = null) {
    const id = randomUUID();
    insert.run(id, userId, requestKey, slot.stationId, slot.type, slot.bikeId,
      slot.startsAt, slot.endsAt, slot.hours, slot.total, Number(slot.startsNow), slot.status, slot.pickedUpAt, groupId);
    return id;
  }
  const update = db.prepare('UPDATE bookings SET status = ?, picked_up_at = ?, returned_at = ?, distance_meters = ? WHERE id = ?');
  const updateWindow = db.prepare('UPDATE bookings SET starts_at = ?, ends_at = ?, hours = ?, total = ? WHERE id = ?');
  const assignBike = db.prepare('UPDATE bookings SET bike_id = ? WHERE id = ?');
  const insertBikeSwap = db.prepare(`INSERT INTO booking_bike_swaps
    (request_id, booking_id, from_bike, to_bike, starts_at, ends_at, reason, staff_id, staff_name, changed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  const bikeSwapRequest = db.prepare(`SELECT booking_id AS bookingId, from_bike AS "from", to_bike AS "to",
    starts_at AS startsAt, ends_at AS endsAt, reason, staff_id AS staffId FROM booking_bike_swaps WHERE request_id = ?`);
  const bikeSwapHistory = db.prepare(`SELECT from_bike AS "from", to_bike AS "to", reason, staff_name AS staffName,
    changed_at AS changedAt FROM booking_bike_swaps WHERE booking_id = ? ORDER BY seq DESC LIMIT 50`);
  const reportFields = `id, bike_id AS bikeId, booking_id AS bookingId, reason, note, created_at AS createdAt,
    closed_at AS closedAt, repair_started_at AS repairStartedAt, assigned_at AS assignedAt`;
  const staffReportFields = reportFields + `, assigned_to AS assignedTo, assigned_name AS assignedName,
    assignment_revision AS assignmentRevision, assignment_actor AS assignmentActor, assignment_action AS assignmentAction`;
  const myReport = db.prepare(`SELECT ${reportFields} FROM bike_reports WHERE user_id = ? AND bike_id = ?
    ORDER BY closed_at IS NULL DESC, created_at DESC, rowid DESC LIMIT 1`);
  const insertReport = db.prepare('INSERT INTO bike_reports (id,user_id,bike_id,booking_id,reason,note,created_at) VALUES (?,?,?,?,?,?,?)');
  const openReports = db.prepare(`SELECT ${reportFields} FROM bike_reports WHERE closed_at IS NULL ORDER BY created_at DESC LIMIT 100`);
  const reportsForBike = db.prepare(`SELECT ${reportFields} FROM bike_reports WHERE bike_id = ?
    ORDER BY closed_at IS NULL DESC, created_at DESC LIMIT 100`);
  const reportWindow = `($bikeId IS NULL OR bike_id = $bikeId) AND ($closed IS NULL OR (closed_at IS NOT NULL) = $closed)
    AND (created_at,id) < ($before,$id)`;
  const reportOrder = 'ORDER BY created_at DESC, id DESC LIMIT $limit';
  const riderReports = db.prepare(`SELECT ${reportFields} FROM bike_reports WHERE user_id = $userId AND ${reportWindow} ${reportOrder}`);
  const staffReports = db.prepare(`SELECT ${staffReportFields} FROM bike_reports WHERE ${reportWindow}
    AND ($work IS NULL OR ($work = 'unassigned' AND assigned_to IS NULL) OR ($work = 'mine' AND assigned_to = $staffId))
    ${reportOrder}`);
  const closeReport = db.prepare('UPDATE bike_reports SET closed_at = coalesce(closed_at, max(created_at, ?)) WHERE id = ?');
  const reportById = db.prepare(`SELECT ${staffReportFields} FROM bike_reports WHERE id = ?`);
  const archiveReportForRepair = db.prepare('UPDATE bike_reports SET repair_started_at = ?, closed_at = max(created_at, ?, ?) WHERE id = ?');
  const setReportAssignment = db.prepare(`UPDATE bike_reports SET assigned_at=?, assigned_to=?, assigned_name=?,
    assignment_revision=?, assignment_actor=?, assignment_action=? WHERE id=?`);
  const correctionFields = 'id, previous_meters AS previousMeters, meters, reason, changed_at AS changedAt, staff_id AS staffId, staff_name AS staffName';
  const mileageHistory = db.prepare('SELECT ' + correctionFields + ' FROM mileage_corrections WHERE booking_id = ? ORDER BY rowid DESC LIMIT 50');
  const latestCorrection = db.prepare('SELECT ' + correctionFields + ' FROM mileage_corrections WHERE booking_id = ? ORDER BY rowid DESC LIMIT 1');
  const saveCorrection = db.prepare('INSERT INTO mileage_corrections VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING');
  const updateMileage = db.prepare('UPDATE bookings SET distance_meters = ? WHERE id = ?');
  const transferFields = 'id, bike_id AS bikeId, station_from AS "from", station_to AS "to", moved_at AS movedAt, staff_id AS staffId, staff_name AS staffName';
  const currentMoves = db.prepare('SELECT ' + transferFields + ' FROM bike_transfers WHERE seq IN (SELECT max(seq) FROM bike_transfers GROUP BY bike_id)');
  const transferHistory = db.prepare('SELECT ' + transferFields + ' FROM bike_transfers WHERE bike_id = ? ORDER BY seq DESC LIMIT 50');
  const transferVersion = db.prepare('SELECT coalesce(max(seq), 0) AS version FROM bike_transfers');
  const saveTransfer = db.prepare(`INSERT INTO bike_transfers (id,bike_id,station_from,station_to,moved_at,staff_id,staff_name)
    VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`);
  const additionFields = `bike_id AS bikeId, station_id AS stationId, type_id AS typeId,
    request_id AS requestId, registered_at AS registeredAt, staff_id AS staffId, staff_name AS staffName`;
  const additions = db.prepare('SELECT ' + additionFields + ' FROM bike_additions ORDER BY seq');
  const additionByRequest = db.prepare('SELECT ' + additionFields + ' FROM bike_additions WHERE request_id = ?');
  const additionVersion = db.prepare('SELECT coalesce(max(seq), 0) AS version FROM bike_additions');
  const saveAddition = db.prepare(`INSERT INTO bike_additions (bike_id,request_id,station_id,type_id,registered_at,staff_id,staff_name)
    VALUES (?,?,?,?,?,?,?)`);
  const stationFields = `station_id AS id, request_id AS requestId, action, name, area, lat, lon, meeting_note AS meetingNote,
    changed_at AS changedAt, staff_id AS staffId, staff_name AS staffName`;
  const stationChanges = db.prepare(`SELECT ${stationFields} FROM station_changes
    JOIN (SELECT min(seq) AS first, max(seq) AS latest FROM station_changes GROUP BY station_id) changes
      ON changes.latest = station_changes.seq ORDER BY changes.first`);
  const stationByRequest = db.prepare('SELECT ' + stationFields + ' FROM station_changes WHERE request_id = ?');
  const stationVersion = db.prepare('SELECT coalesce(max(seq), 0) AS version FROM station_changes');
  const saveStationChange = db.prepare(`INSERT INTO station_changes
    (request_id,station_id,action,name,area,lat,lon,meeting_note,changed_at,staff_id,staff_name) VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const pauseFields = `station_id AS id, request_id AS requestId, action, minutes, reason, until_at AS "until",
    changed_at AS changedAt, staff_id AS staffId, staff_name AS staffName`;
  const stationPauses = db.prepare(`SELECT ${pauseFields} FROM station_pause_events
    WHERE seq IN (SELECT max(seq) FROM station_pause_events GROUP BY station_id)`);
  const pauseByRequest = db.prepare('SELECT ' + pauseFields + ' FROM station_pause_events WHERE request_id = ?');
  const pauseVersion = db.prepare('SELECT coalesce(max(seq), 0) AS version FROM station_pause_events');
  const saveStationPause = db.prepare(`INSERT INTO station_pause_events
    (request_id,station_id,action,minutes,reason,until_at,changed_at,staff_id,staff_name) VALUES (?,?,?,?,?,?,?,?,?)`);
  let locations, registrations, stationUpdates, pauses, catalog, version;
  function syncCatalog() {
    const next = [transferVersion, additionVersion, stationVersion, pauseVersion].map(query => query.get().version).join(':');
    if (next !== version) {
      locations = new Map(currentMoves.all().map(row => [row.bikeId, row]));
      const added = additions.all();
      registrations = new Map(added.map(row => [row.bikeId, row]));
      stationUpdates = new Map(stationChanges.all().map(row => [row.id, row]));
      pauses = new Map(stationPauses.all().map(row => [row.id, row]));
      const fleetCatalog = movedCatalog(registeredCatalog(baseCatalog, added), locations);
      catalog = pausedCatalog(updatedStationCatalog(fleetCatalog, stationUpdates), pauses);
      configureCatalog(catalog);
      version = next;
    }
  }

  return async (request, response, path) => {
    const method = request.method;
    syncCatalog();
    if (method === 'GET' && path === '/api/catalog') {
      json(response, 200, { ...catalog, settings: { ...catalog.settings, monthlyRideGoal: true, bookingBikeSwap: true, staffEmailLookup: true } });
      return true;
    }
    if (path === '/api/staff/stations' && ['GET', 'POST'].includes(method)) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      if (method === 'GET') {
        json(response, 200, { canManage: true, canPause: true, canDescribe: true, stations: staffStationRecords(catalog, stationUpdates, pauses) });
      } else {
        const body = await readJson(request);
        const input = checked(() => readStationChange(body));
        const result = transaction(db, () => {
          const actor = requireUser(request);
          if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
          syncCatalog();
          const previous = stationByRequest.get(input.requestId);
          const current = catalog.stations.find(station => station.id === input.id);
          const row = checked(() => stationChange(input, current, stationUpdates.get(input.id), previous, actor), 409);
          if (!previous) saveStationChange.run(row.requestId, row.id, row.action, row.name, row.area, row.lat, row.lon,
            row.meetingNote, row.changedAt, row.staffId, row.staffName);
          return { stationId: row.id, created: !previous && row.action === 'add' };
        });
        syncCatalog();
        json(response, result.created ? 201 : 200, { stationId: result.stationId });
      }
      return true;
    }
    if (path === '/api/staff/station-pause' && method === 'POST') {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const body = await readJson(request);
      const input = checked(() => readStationPause(body));
      const result = transaction(db, () => {
        const actor = requireUser(request);
        if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
        syncCatalog();
        const previous = pauseByRequest.get(input.requestId);
        const station = catalog.stations.find(station => station.id === input.id);
        const row = checked(() => stationPauseChange(input, station, pauses.get(input.id), previous, actor), 409);
        if (!previous) saveStationPause.run(row.requestId, row.id, row.action, row.minutes, row.reason, row.until, row.changedAt, row.staffId, row.staffName);
        return { stationId: row.id, until: row.until };
      });
      json(response, 200, result);
      return true;
    }
    if (path === '/api/staff/bike-transfers' && (method === 'GET' || method === 'PATCH')) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      if (method === 'GET') {
        const bike = new URL(request.url, 'http://localhost').searchParams.get('bike');
        if (!bike) throw new HttpError(400, 'Укажите велосипед.');
        json(response, 200, { transfers: transferHistory.all(bike) });
      } else {
        const body = await readJson(request);
        const input = checked(() => readBikeTransfer(body));
        const row = transaction(db, () => {
          const actor = requireUser(request);
          if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
          syncCatalog();
          const now = Date.now();
          const latest = locations.get(input.bikeId);
          const booking = active.all(now).some(item => item.bikeId === input.bikeId);
          const moved = checked(() => bikeTransfer(input, latest, booking, repairMap().has(input.bikeId), actor, now), 409);
          if (moved === latest) return moved;
          if (!saveTransfer.run(moved.id, moved.bikeId, moved.from, moved.to, moved.movedAt, moved.staffId, moved.staffName).changes) {
            throw new HttpError(409, 'Запрос переноса уже использован. Обновите парк.');
          }
          return moved;
        });
        json(response, 200, { transfer: row });
      }
      return true;
    }
    const mileage = /^\/api\/staff\/bookings\/([a-f0-9-]{36})\/mileage$/.exec(path);
    if (mileage && (method === 'GET' || method === 'PATCH')) {
      const staff = requireUser(request);
      if (staff.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const id = mileage[1];
      if (method === 'GET') {
        const booking = byId.get(id);
        if (!booking) throw new HttpError(404, 'Бронь не найдена.');
        json(response, 200, { supported: true, distanceMeters: booking.distanceMeters, corrections: mileageHistory.all(id) });
      } else {
        const body = await readJson(request);
        const actor = requireUser(request);
        if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
        const input = checked(() => readMileageCorrection(body));
        transaction(db, () => {
          const booking = byId.get(id);
          if (!booking) throw new HttpError(404, 'Бронь не найдена.');
          const row = checked(() => mileageCorrection(booking, latestCorrection.get(id), input, actor), 409);
          if (!row) return;
          if (!saveCorrection.run(row.id, id, row.previousMeters, row.meters, row.reason, row.changedAt, row.staffId, row.staffName).changes) {
            throw new HttpError(409, 'Это исправление уже использовано. Обновите карточку.');
          }
          updateMileage.run(row.meters, id);
        });
        json(response, 200, { ok: true });
      }
      return true;
    }
    if (method === 'GET' && ['/api/bike-reports/history', '/api/staff/bike-reports/history'].includes(path)) {
      const user = requireUser(request);
      const staff = path.startsWith('/api/staff/');
      if (staff && user.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const { bikeId, state, cursor } = readReportHistory(new URL(request.url, 'http://localhost').searchParams, staff);
      const bindings = { bikeId, closed: state === 'all' ? null : Number(state === 'reviewed'),
        before: cursor?.time ?? Number.MAX_SAFE_INTEGER, id: cursor?.id ?? 'ffffffff-ffff-ffff-ffff-ffffffffffff', limit: reportPageSize + 1 };
      const work = ['mine', 'unassigned'].includes(state) ? state : null;
      const reports = staff ? staffReports.all({ ...bindings, work, staffId: user.id }).map(staffReportRecord)
        : riderReports.all({ ...bindings, userId: user.id });
      json(response, 200, { supported: true, canAssign: staff, reports });
      return true;
    }
    if (path === '/api/bike-reports' && (method === 'GET' || method === 'POST')) {
      const user = requireUser(request);
      if (method === 'GET') {
        const bike = new URL(request.url, 'http://localhost').searchParams.get('bike');
        json(response, 200, { supported: true, report: myReport.get(user.id, bike) ?? null });
      } else {
        const payload = await readJson(request);
        const data = checked(() => readBikeReport(payload));
        const report = transaction(db, () => {
          if (data.bookingId) {
            const booking = byId.get(data.bookingId);
            if (!booking || booking.userId !== user.id || booking.bikeId !== data.bikeId) throw new HttpError(404, 'Бронь не найдена.');
          }
          const previous = myReport.get(user.id, data.bikeId);
          if (previous && previous.closedAt == null) return previous;
          insertReport.run(randomUUID(), user.id, data.bikeId, data.bookingId, data.reason, data.note, Date.now());
          return myReport.get(user.id, data.bikeId);
        });
        json(response, 200, { report });
      }
      return true;
    }
    if (path === '/api/staff/bike-reports' && (method === 'GET' || method === 'PATCH')) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      if (method === 'GET') {
        const bike = new URL(request.url, 'http://localhost').searchParams.get('bike');
        json(response, 200, { supported: true, reports: bike ? reportsForBike.all(bike) : openReports.all() });
      } else {
        const input = await readJson(request);
        if (input.operation === 'assignment') {
          const command = checked(() => readReportAssignment(input));
          const report = transaction(db, () => {
            const actor = requireUser(request);
            if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
            const current = reportById.get(command.id);
            if (!current) throw new HttpError(404, 'Сообщение не найдено.');
            const next = checked(() => reportAssignment(current, command, actor), 409);
            if (next !== current) setReportAssignment.run(next.assignedAt, next.assignedTo, next.assignedName,
              next.assignmentRevision, next.assignmentActor, next.assignmentAction, next.id);
            return staffReportRecord(next);
          });
          json(response, 200, { report });
          return true;
        }
        if (input.operation === 'repair') {
          const { id, note } = checked(() => readReportedRepair(input));
          const report = transaction(db, () => {
            const actor = requireUser(request);
            if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
            syncCatalog();
            const item = reportById.get(id);
            if (!item) throw new HttpError(404, 'Сообщение не найдено.');
            if (item.repairStartedAt != null) return item;
            if (item.closedAt != null) throw new HttpError(409, 'Сообщение уже отмечено проверенным.');
            checked(() => requireReportWork(item, actor), 409);
            const now = Date.now();
            const repair = checked(() => repairChange({ bikeId: item.bikeId, action: 'repair', note },
              active.all(now), repairMap().get(item.bikeId), now), 409);
            recordRepair.run(item.bikeId, repair.since, repair.note, JSON.stringify({ id: actor.id, name: actor.name }));
            archiveReportForRepair.run(repair.since, repair.since, now, id);
            return reportById.get(id);
          });
          json(response, 200, { report: staffReportRecord(report) });
          return true;
        }
        if (input.operation != null) throw new HttpError(400, 'Неизвестное действие с обращением.');
        transaction(db, () => {
          const actor = requireUser(request);
          if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
          const report = typeof input.id === 'string' && reportById.get(input.id);
          if (!report) throw new HttpError(404, 'Сообщение не найдено.');
          if (report.closedAt != null) return;
          checked(() => requireReportWork(report, actor), 409);
          closeReport.run(Date.now(), input.id);
        });
        json(response, 200, { ok: true });
      }
      return true;
    }
    if (method === 'GET' && path === '/api/availability') {
      const params = new URL(request.url, 'http://localhost').searchParams;
      const start = params.has('start') ? Number(params.get('start')) : undefined;
      const hours = params.has('hours') ? Number(params.get('hours')) : 1;
      const now = Date.now();
      const bikeId = params.get('bike') ?? undefined;
      const bookings = active.all(now);
      const repairs = repairMap();
      const result = checked(() => {
        if (params.get('now') !== '1') return stationAvailability(bookings, start, hours, now, bikeId, repairs);
        return bikeId === undefined ? stationStockNow(bookings, hours, now, repairs) : bikeTariffs(bookings, bikeId, now, repairs);
      });
      json(response, 200, result);
      return true;
    }
    if (method === 'GET' && path === '/api/availability/options') {
      const params = new URL(request.url, 'http://localhost').searchParams;
      const data = { stationId: params.get('station'), day: params.get('day'), type: params.get('type'),
        hours: params.get('hours'), bikeId: params.get('bike'), scope: params.get('scope'), quantity: params.get('quantity') };
      const now = Date.now();
      json(response, 200, checked(() => rentalTimeOptions(active.all(now), data, now, repairMap())));
      return true;
    }
    if (path === '/api/staff/bike-repairs' && method === 'GET') {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const bike = new URL(request.url, 'http://localhost').searchParams.get('bike');
      if (!bike) throw new HttpError(400, 'Укажите велосипед.');
      const repairs = historyByBike.all({ bike }).map(row => ({
        ...row, sentBy: JSON.parse(row.sentBy), returnedBy: JSON.parse(row.returnedBy),
      }));
      json(response, 200, { repairs });
      return true;
    }
    if (path === '/api/staff/bikes' && ['GET', 'POST', 'PATCH'].includes(method)) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      if (method === 'GET') {
        const now = Date.now();
        const bikes = fleetInventory(active.all(now), repairMap(), now)
          .map(bike => ({ ...bike, transferId: locations.get(bike.id)?.id ?? null,
            registeredAt: registrations.get(bike.id)?.registeredAt ?? null, registeredBy: registrations.get(bike.id)?.staffName ?? null }));
        json(response, 200, { bikes, canRepair: true, canTransfer: true, canRegister: true });
      } else if (method === 'POST') {
        const body = await readJson(request);
        const input = checked(() => readBikeRegistration(body));
        const result = transaction(db, () => {
          const actor = requireUser(request);
          if (actor.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
          syncCatalog();
          const previous = additionByRequest.get(input.requestId);
          const row = checked(() => bikeRegistration(input, previous, catalog, actor), 409);
          if (!previous) saveAddition.run(row.bikeId, row.requestId, row.stationId, row.typeId, row.registeredAt, row.staffId, row.staffName);
          return { bike: registrationResult(row), created: !previous };
        });
        json(response, result.created ? 201 : 200, { bike: result.bike });
      } else {
        const data = await readJson(request);
        transaction(db, () => {
          syncCatalog();
          const user = requireUser(request);
          if (user.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
          const staff = JSON.stringify({ id: user.id, name: user.name });
          const now = Date.now();
          const change = checked(() => repairChange(data, active.all(now), repairMap().get(data.bikeId), now), 409);
          if (change) recordRepair.run(data.bikeId, change.since, change.note, staff);
          else {
            recordReturnStaff.run(staff, data.bikeId);
            endRepair.run(data.bikeId);
          }
        });
        json(response, 200, { ok: true });
      }
      return true;
    }
    const contactMatch = /^\/api\/staff\/bookings\/([a-f0-9-]{36})\/contact$/.exec(path);
    if (method === 'GET' && contactMatch) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const contact = riderContact.get(contactMatch[1]);
      if (!contact) throw new HttpError(404, 'Бронь не найдена.');
      json(response, 200, contact);
      return true;
    }
    if (method === 'GET' && path === '/api/staff/bookings') {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const params = new URL(request.url, 'http://localhost').searchParams;
      const bikeId = params.get('bike');
      if (params.get('active') === '1') {
        json(response, 200, { bookings: staffActive.all(Date.now(), bikeId, bikeId).map(publicBooking) });
        return true;
      }
      if (params.has('reportSince')) {
        const since = Number(params.get('reportSince'));
        if (!Number.isSafeInteger(since) || since <= 0) throw new HttpError(400, 'Проверьте дату начала отчёта.');
        json(response, 200, { bookings: staffReport.all(since, since, bikeId, bikeId).map(publicBooking) });
        return true;
      }
      const bookings = bikeId ? staffByBike.all(bikeId) : staffList.all();
      json(response, 200, { bookings: bookings.map(staffBooking) });
      return true;
    }
    if (path === '/api/bookings' && method === 'GET') {
      const user = requireUser(request);
      const params = new URL(request.url, 'http://localhost').searchParams;
      const status = params.get('status');
      const bookings = status === 'current' ? currentByUser.all(user.id, Date.now())
        : (status === 'picked_up' ? ridesByUser : byUser).all(user.id);
      json(response, 200, { bookings: bookings.map(publicBooking) });
      return true;
    }
    if (path === '/api/bookings' && method === 'POST') {
      requireUser(request);
      const data = await readJson(request);
      const user = requireUser(request);
      checked(() => validateRequestKey(data.requestKey));
      const result = transaction(db, () => {
        syncCatalog();
        const previous = byKey.get(user.id, data.requestKey);
        if (previous) {
          if (!sameBooking(previous, data)) throw new HttpError(409, 'Этот запрос уже использован для другой брони.');
          return { booking: previous, created: false };
        }
        const now = Date.now();
        const slot = checked(() => allocateBooking(active.all(now), data, now, repairMap()), 409);
        const id = insertBooking(slot, user.id, data.requestKey);
        return { booking: byId.get(id), created: true };
      });
      json(response, result.created ? 201 : 200, { booking: publicBooking(result.booking) });
      return true;
    }
    if (path === '/api/booking-groups' && method === 'GET') {
      const user = requireUser(request);
      const key = new URL(request.url, 'http://localhost').searchParams.get('request');
      checked(() => validateRequestKey(key));
      const record = groupByKey.get(user.id, key);
      json(response, 200, { group: record ? bookingGroupResult(record, groupBookings.all(record.id, user.id).map(publicBooking)) : null });
      return true;
    }
    if (path === '/api/booking-groups' && method === 'POST') {
      requireUser(request);
      const body = await readJson(request);
      const data = checked(() => readBookingGroup(body));
      const user = requireUser(request);
      const { record, created } = transaction(db, () => {
        syncCatalog();
        const previous = groupByKey.get(user.id, data.requestKey);
        if (previous) {
          if (!sameBookingGroup(previous, data)) throw new HttpError(409, 'Этот запрос уже использован для другой группы.');
          return { record: previous, created: false };
        }
        const now = Date.now();
        const slots = checked(() => allocateBookingGroup(active.all(now), data, now, repairMap()), 409);
        const id = randomUUID();
        insertGroup.run(id, user.id, data.requestKey, data.stationId, data.type, data.hours, data.startsAt, data.quantity);
        for (const slot of slots) insertBooking(slot, user.id, randomUUID(), id);
        return { record: { ...data, id }, created: true };
      });
      const group = bookingGroupResult(record, groupBookings.all(record.id, user.id).map(publicBooking));
      json(response, created ? 201 : 200, { group });
      return true;
    }
    const groupId = /^\/api\/booking-groups\/([a-f0-9-]{36})$/.exec(path)?.[1];
    if (groupId && method === 'GET') {
      const user = requireUser(request);
      const record = groupById.get(user.id, groupId);
      if (!record) throw new HttpError(404, 'Групповая бронь не найдена.');
      json(response, 200, { group: bookingGroupResult(record, groupBookings.all(groupId, user.id).map(publicBooking)) });
      return true;
    }
    if (path === '/api/staff/bookings/email-lookup' && method === 'POST') {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const data = await readJson(request);
      const email = checked(() => emailAddress(data?.email));
      json(response, 200, { bookings: staffMatchesByEmail.all(email, Date.now()).map(publicBooking) });
      return true;
    }
    const swapId = /^\/api\/staff\/bookings\/([a-f0-9-]{36})\/bike-swap$/.exec(path)?.[1];
    if (swapId && ['GET', 'POST'].includes(method)) {
      if (requireUser(request).role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
      const read = () => {
        const booking = byId.get(swapId);
        if (!booking) throw new HttpError(404, 'Бронь не найдена.');
        return booking;
      };
      if (method === 'GET') {
        const booking = read();
        const now = Date.now();
        json(response, 200, { currentBike: booking.bikeId, candidates: replacementBikes(booking, active.all(now), now, repairMap()),
          history: bikeSwapHistory.all(swapId) });
        return true;
      }
      const body = await readJson(request);
      const input = checked(() => readBikeSwap(body));
      const booking = transaction(db, () => {
        const staff = requireUser(request);
        if (staff.role !== 'admin') throw new HttpError(403, 'Раздел для сотрудников.');
        syncCatalog();
        const existing = read();
        const previous = bikeSwapRequest.get(input.requestId);
        if (previous) {
          if (!sameBikeSwap(previous, swapId, input, staff.id)) throw new HttpError(409, 'Этот запрос уже использован для другой замены.');
          return existing;
        }
        const now = Date.now();
        const replacements = replacementBikes(existing, active.all(now), now, repairMap());
        const change = checked(() => swapBookingBike(existing, replacements, input, staff, now), 409);
        assignBike.run(change.to, swapId);
        insertBikeSwap.run(change.requestId, swapId, change.from, change.to, change.startsAt, change.endsAt,
          change.reason, change.staffId, change.staffName, change.changedAt);
        return read();
      });
      json(response, 200, { booking: publicBooking(booking) });
      return true;
    }
    const tracking = /^\/api\/bookings\/([a-f0-9-]{36})\/tracking$/.exec(path);
    if (tracking && (method === 'GET' || method === 'POST')) {
      requireUser(request);
      const data = method === 'POST' ? await readJson(request) : null;
      const input = method === 'POST' ? checked(() => readSimulationCommand(data)) : null;
      const id = tracking[1];
      const snapshot = () => {
        const user = requireUser(request);
        const booking = byId.get(id);
        if (!booking || (user.role !== 'admin' && booking.userId !== user.id)) throw new HttpError(404, 'Бронь не найдена.');
        const serverTime = Date.now();
        if (booking.status !== 'picked_up') return { supported: true, active: false, serverTime, session: null };
        const saved = readSimulation.get(id);
        const previous = saved ? JSON.parse(saved.session) : null;
        let session = previous;
        if (input) {
          syncCatalog();
          session = checked(() => changeSimulation(previous, input, () => {
            const station = stationById(booking.stationId);
            if (!station) throw Error('Для станции ещё не заданы координаты.');
            return simulationCourse(station, routeCatalog);
          }, serverTime), 409);
          if (session !== previous) saveSimulation.run(id, JSON.stringify(session));
        }
        return { supported: true, active: true, serverTime, session };
      };
      json(response, 200, input ? transaction(db, snapshot) : snapshot());
      return true;
    }
    const match = /^\/api\/bookings\/([a-f0-9-]{36})(?:\/(cancel|pickup|return|reschedule|extend))?$/.exec(path);
    if (!match || method !== (match[2] ? 'POST' : 'GET')) return false;
    const [, id, action] = match;
    let user = requireUser(request);
    if (action === 'reschedule' || action === 'extend') {
      const input = await readJson(request);
      user = requireUser(request);
      const extending = action === 'extend';
      const persist = extending ? input.hours != null : input.save === true;
      const evaluate = extending ? rideExtension : rescheduleBooking;
      const changeWindow = () => {
        syncCatalog();
        const booking = byId.get(id);
        if (!booking || booking.userId !== user.id) throw new HttpError(404, 'Бронь не найдена.');
        const now = Date.now();
        const result = checked(() => evaluate(booking, active.all(now), { ...input, save: persist }, now, repairMap()), 409);
        if (!persist) return result;
        const updated = result.booking;
        if (updated.startsAt !== booking.startsAt || updated.endsAt !== booking.endsAt) {
          updateWindow.run(updated.startsAt, updated.endsAt, updated.hours, updated.total, id);
        }
        return { booking: publicBooking(updated) };
      };
      json(response, 200, persist ? transaction(db, changeWindow) : changeWindow());
      return true;
    }
    let distanceKm;
    if (action === 'return' && (request.headers['transfer-encoding'] || Number(request.headers['content-length']) > 0)) {
      ({ distanceKm } = await readJson(request));
      user = requireUser(request);
    }
    const staff = user.role === 'admin';
    function bookingForUser() {
      const booking = byId.get(id);
      if (!booking || (!staff && booking.userId !== user.id)) throw new HttpError(404, 'Бронь не найдена.');
      return booking;
    }
    const booking = action ? transaction(db, () => {
      const item = bookingForUser();
      const now = Date.now();
      Object.assign(item, checked(() => bookingChanges(item, action, active.all(now), { staff, now, distanceKm }), 409));
      update.run(item.status, item.pickedUpAt, item.returnedAt, item.distanceMeters, item.id);
      return item;
    }) : bookingForUser();
    json(response, 200, { booking: publicBooking(booking) });
    return true;
  };
}
