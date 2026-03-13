const supabaseUrl = window.SUPABASE_URL;
const supabaseAnonKey = window.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  alert("Missing Supabase config in config.js");
  throw new Error("Missing Supabase config");
}

const client = supabase.createClient(supabaseUrl, supabaseAnonKey);
const FIXED_SOCIETY_ID = 101;
const FIXED_COUNCIL_ID = "C-01";

const el = (id) => document.getElementById(id);

const columnLabels = {
  house_no: "Flat",
  block_no: "Block",
  owner_name: "Name",
  contact: "Phone",
  resident_email: "Email",
  type: "Resident Type",
  maintenance_charges: "Monthly Maintenance",
  staff_id: "Staff Code",
  role_id: "Job Code",
  role_name: "Job Name",
  salary: "Monthly Salary",
  address: "Address",
  visitor_id: "Visitor Code",
  visitor_name: "Visitor Name",
  visitor_contact: "Visitor Phone",
  arrival_time: "Arrival",
  departure_time: "Departure",
  visiting_house_no: "Visiting Flat",
  resident_name: "Resident Name",
  code_no: "Amenity Code",
  amenity_type: "Amenity Type",
  timings: "Timings",
  users: "Residents Using It",
};

const toastEl = el("toast");
let toastTimer;
let residentsRows = [];
let staffRows = [];
let visitorsRows = [];
let amenitiesRows = [];
let confirmResolver = null;

function toast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.style.background = isError ? "#b42318" : "#111827";
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}

function societyId() {
  return FIXED_SOCIETY_ID;
}

function renderTable(tableId, rows, options = {}) {
  const table = el(tableId);
  if (!rows || rows.length === 0) {
    table.innerHTML = "<tr><td>No records yet</td></tr>";
    return;
  }

  const cols = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  if (options.deleteKey && !cols.includes("_action")) cols.push("_action");
  const thead = `<thead><tr>${cols
    .map((c) => `<th>${c === "_action" ? "Action" : columnLabels[c] || c.replaceAll("_", " ")}</th>`)
    .join("")}</tr></thead>`;
  const tbody = `<tbody>${rows
    .map(
      (r) =>
        `<tr>${cols
          .map((c) => {
            if (c === "_action") {
              const id = r[options.deleteKey];
              return `<td><button class="btn table-delete row-delete" data-type="${options.deleteType}" data-id="${String(id)}">Delete</button></td>`;
            }
            return `<td>${formatCell(r[c])}</td>`;
          })
          .join("")}</tr>`
    )
    .join("")}</tbody>`;
  table.innerHTML = thead + tbody;
}

function formatCell(value) {
  if (value == null) return "";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatDateTime(value) {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function askConfirm(message) {
  return new Promise((resolve) => {
    const modal = el("confirmModal");
    const text = el("confirmMessage");
    text.textContent = message;

    confirmResolver = resolve;
    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
  });
}

function closeConfirm(result) {
  const modal = el("confirmModal");
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");

  if (confirmResolver) {
    confirmResolver(result);
    confirmResolver = null;
  }
}

function filterRows(rows, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) =>
    Object.values(row).some((value) => String(value ?? "").toLowerCase().includes(q))
  );
}

function renderResidentsFiltered() {
  const rows = filterRows(residentsRows, el("searchResidents")?.value);
  renderTable("residentsTable", rows, { deleteKey: "house_no", deleteType: "resident" });
}

function renderStaffFiltered() {
  const rows = filterRows(staffRows, el("searchStaff")?.value);
  renderTable("staffTable", rows, { deleteKey: "staff_id", deleteType: "staff" });
}

function renderVisitorsFiltered() {
  const rows = filterRows(visitorsRows, el("searchVisitors")?.value);
  renderTable("visitorsTable", rows, { deleteKey: "visitor_id", deleteType: "visitor" });
}

function renderAmenitiesFiltered() {
  const rows = filterRows(amenitiesRows, el("searchAmenities")?.value);
  renderTable("amenitiesTable", rows, { deleteKey: "code_no", deleteType: "amenity" });
}

async function run(label, fn) {
  try {
    const result = await fn();
    toast(`${label} success`);
    return result;
  } catch (err) {
    console.error(err);
    toast(`${label} failed: ${err.message}`, true);
    throw err;
  }
}

async function refreshSessionUI() {
  const { data } = await client.auth.getSession();
  const user = data.session?.user;
  el("sessionUser").textContent = user ? `Logged in: ${user.email}` : "Not signed in";
}

async function signOut() {
  const { error } = await client.auth.signOut();
  if (error) throw error;
  window.location.href = "./login.html";
}

async function ensureLoggedIn() {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) {
    window.location.href = "./login.html";
    return false;
  }
  return true;
}

function activateStep(step) {
  document.querySelectorAll(".step-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.step === step);
  });
  document.querySelectorAll(".panel").forEach((panel) => {
    panel.classList.toggle("active", panel.dataset.panel === step);
  });
}

function setSummaryValue(id, value) {
  const node = el(id);
  if (!node) return;
  node.textContent = String(value ?? 0);
}

async function loadSummary() {
  const sid = societyId();
  const todayUtc = new Date().toISOString().slice(0, 10);
  const [residentsRes, staffRes, visitorsRes, amenitiesRes] = await Promise.all([
    client.from("residents").select("house_no", { count: "exact", head: true }).eq("society_id", sid),
    client.from("staff").select("staff_id", { count: "exact", head: true }).eq("society_id", sid),
    client.from("visitors").select("visitor_id", { count: "exact", head: true }).eq("society_id", sid).eq("visit_date", todayUtc),
    client.from("amenities").select("code_no", { count: "exact", head: true }).eq("society_id", sid),
  ]);

  if (residentsRes.error) throw residentsRes.error;
  if (staffRes.error) throw staffRes.error;
  if (visitorsRes.error) throw visitorsRes.error;
  if (amenitiesRes.error) throw amenitiesRes.error;

  setSummaryValue("sumResidents", residentsRes.count || 0);
  setSummaryValue("sumStaff", staffRes.count || 0);
  setSummaryValue("sumVisitorsToday", visitorsRes.count || 0);
  setSummaryValue("sumAmenities", amenitiesRes.count || 0);
}

async function addResident() {
  const payload = {
    house_no: el("rHouseNo").value.trim(),
    block_no: el("rBlockNo").value.trim(),
    owner_name: el("rOwnerName").value.trim(),
    contact: el("rContact").value.trim(),
    resident_email: el("rEmail").value.trim(),
    type: el("rType").value,
    maintenance_charges: Number(el("rMaint").value || 0),
    society_id: societyId(),
    council_id: FIXED_COUNCIL_ID,
  };

  const { error } = await client.from("residents").insert(payload);
  if (error) throw error;
  await loadResidents();
  await loadSummary();
}

async function deleteResidentById(houseNo) {
  // Remove linked visitors first because visitors.visiting_house_no uses a restrict FK.
  const { error: visitorDeleteError } = await client
    .from("visitors")
    .delete()
    .eq("visiting_house_no", houseNo)
    .eq("society_id", societyId());
  if (visitorDeleteError) throw visitorDeleteError;

  const { error } = await client
    .from("residents")
    .delete()
    .eq("house_no", houseNo)
    .eq("society_id", societyId());
  if (error) throw error;
  await loadResidents();
  await loadSummary();
}

async function loadResidents() {
  const { data, error } = await client
    .from("residents")
    .select("house_no,block_no,owner_name,contact,resident_email,type,maintenance_charges")
    .eq("society_id", societyId())
    .order("block_no", { ascending: true })
    .order("house_no", { ascending: true });
  if (error) throw error;
  residentsRows = data || [];
  renderResidentsFiltered();
}

async function saveRole() {
  const payload = {
    role_id: el("roleId").value.trim(),
    role_name: el("roleName").value.trim(),
    salary: Number(el("roleSalary").value || 0),
  };

  const { error } = await client.from("staff_roles").upsert(payload);
  if (error) throw error;
}

async function addStaff() {
  const payload = {
    staff_id: el("sStaffId").value.trim(),
    contact: el("sContact").value.trim(),
    address: el("sAddress").value.trim(),
    role_id: el("sRoleId").value.trim(),
    society_id: societyId(),
    council_id: FIXED_COUNCIL_ID,
  };

  const { error } = await client.from("staff").insert(payload);
  if (error) throw error;
  await loadStaff();
  await loadSummary();
}

async function deleteStaffById(staffId) {
  const { error } = await client
    .from("staff")
    .delete()
    .eq("staff_id", staffId)
    .eq("society_id", societyId());
  if (error) throw error;
  await loadStaff();
  await loadSummary();
}

async function loadStaff() {
  const { data, error } = await client
    .from("staff")
    .select("staff_id,contact,address,role_id,staff_roles(role_name,salary)")
    .eq("society_id", societyId())
    .order("staff_id", { ascending: true });
  if (error) throw error;

  const rows = (data || []).map((item) => ({
    staff_id: item.staff_id,
    contact: item.contact,
    address: item.address,
    role_id: item.role_id,
    role_name: item.staff_roles?.role_name,
    salary: item.staff_roles?.salary,
  }));

  staffRows = rows;
  renderStaffFiltered();
}

async function addVisitor() {
  const arrivalInput = el("vArrival").value;
  const departureInput = el("vDeparture").value;

  const arrivalIso = arrivalInput ? new Date(arrivalInput).toISOString() : new Date().toISOString();
  const departureIso = departureInput ? new Date(departureInput).toISOString() : null;

  if (departureIso && new Date(departureIso) < new Date(arrivalIso)) {
    throw new Error("Departure time cannot be before arrival time");
  }

  const payload = {
    visitor_id: el("vId").value.trim(),
    name: el("vName").value.trim(),
    contact: el("vContact").value.trim(),
    arrival_time: arrivalIso,
    departure_time: departureIso,
    society_id: societyId(),
    visiting_house_no: el("vHouse").value.trim(),
  };

  const { error } = await client.from("visitors").insert(payload);
  if (error) throw error;
  await loadVisitors();
  await loadSummary();
}

async function deleteVisitorById(visitorId) {
  const { error } = await client
    .from("visitors")
    .delete()
    .eq("visitor_id", visitorId)
    .eq("society_id", societyId());
  if (error) throw error;

  await loadVisitors();
  await loadSummary();
}

async function loadVisitors() {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const { data, error } = await client
    .from("visitors")
    .select("visitor_id,name,contact,arrival_time,departure_time,visiting_house_no,residents(owner_name,resident_email)")
    .eq("society_id", societyId())
    .eq("visit_date", todayUtc)
    .order("arrival_time", { ascending: false });
  if (error) throw error;

  const rows = (data || []).map((item) => ({
    visitor_id: item.visitor_id,
    visitor_name: item.name,
    visitor_contact: item.contact,
    arrival_time: formatDateTime(item.arrival_time),
    departure_time: formatDateTime(item.departure_time),
    visiting_house_no: item.visiting_house_no,
    resident_name: item.residents?.owner_name,
    resident_email: item.residents?.resident_email,
  }));

  visitorsRows = rows;
  renderVisitorsFiltered();
}

async function saveAmenityType() {
  const payload = {
    amenity_type_id: el("atId").value.trim(),
    type_name: el("atName").value.trim(),
    management_charges: Number(el("atCharge").value || 0),
  };

  const { error } = await client.from("amenity_types").upsert(payload);
  if (error) throw error;
}

async function saveAmenity() {
  const payload = {
    code_no: el("aCode").value.trim(),
    timings: el("aTimings").value.trim(),
    amenity_type_id: el("aTypeId").value.trim(),
    society_id: societyId(),
  };

  const { error } = await client.from("amenities").upsert(payload);
  if (error) throw error;
  await loadAmenities();
  await loadSummary();
}

async function deleteAmenityById(code) {
  const { error } = await client
    .from("amenities")
    .delete()
    .eq("code_no", code)
    .eq("society_id", societyId());
  if (error) throw error;

  await loadAmenities();
  await loadSummary();
}

async function handleRowDelete(type, id) {
  if (!type || !id) return;

  if (type === "resident") {
    const confirmed = await askConfirm(
      `Delete resident ${id}? This will also delete all linked visitor records for this flat.`
    );
    if (!confirmed) return;
    await deleteResidentById(id);
    return;
  }

  if (type === "staff") {
    const confirmed = await askConfirm(`Delete staff member ${id}?`);
    if (!confirmed) return;
    await deleteStaffById(id);
    return;
  }

  if (type === "visitor") {
    const confirmed = await askConfirm(`Delete visitor entry ${id}?`);
    if (!confirmed) return;
    await deleteVisitorById(id);
    return;
  }

  if (type === "amenity") {
    const confirmed = await askConfirm(`Delete amenity ${id}?`);
    if (!confirmed) return;
    await deleteAmenityById(id);
  }
}

async function mapAmenity() {
  const payload = {
    house_no: el("aHouseNo").value.trim(),
    code_no: el("aCode").value.trim(),
  };
  const { error } = await client.from("resident_amenities").insert(payload);
  if (error) throw error;
  await loadAmenities();
}

async function loadAmenities() {
  const [amenitiesRes, mappingsRes] = await Promise.all([
    client
      .from("amenities")
      .select("code_no,timings,amenity_types(type_name)")
      .eq("society_id", societyId())
      .order("code_no", { ascending: true }),
    client
      .from("resident_amenities")
      .select("code_no,house_no,residents(owner_name,block_no)")
      .order("code_no", { ascending: true }),
  ]);

  if (amenitiesRes.error) throw amenitiesRes.error;
  if (mappingsRes.error) throw mappingsRes.error;

  const rows = [];
  const amenityByCode = new Map();
  for (const a of amenitiesRes.data || []) {
    amenityByCode.set(a.code_no, {
      code_no: a.code_no,
      amenity_type: a.amenity_types?.type_name,
      timings: a.timings,
      users: [],
    });
  }

  for (const m of mappingsRes.data || []) {
    const row = amenityByCode.get(m.code_no);
    if (!row) continue;
    row.users.push(`${m.house_no} (${m.residents?.owner_name || "Unknown"})`);
  }

  for (const item of amenityByCode.values()) {
    rows.push({
      code_no: item.code_no,
      amenity_type: item.amenity_type,
      timings: item.timings,
      users: item.users.join(", "),
    });
  }

  amenitiesRows = rows;
  renderAmenitiesFiltered();
}

function bindEvents() {
  el("signOutBtn").addEventListener("click", () => run("Sign out", signOut));

  el("addResidentBtn").addEventListener("click", () => run("Resident saved", addResident));
  el("loadResidentsBtn").addEventListener("click", () => run("Residents loaded", loadResidents));

  el("saveRoleBtn").addEventListener("click", () => run("Job role saved", saveRole));
  el("addStaffBtn").addEventListener("click", () => run("Staff member saved", addStaff));
  el("loadStaffBtn").addEventListener("click", () => run("Staff list loaded", loadStaff));

  el("addVisitorBtn").addEventListener("click", () => run("Visitor entry saved", addVisitor));
  el("loadVisitorsBtn").addEventListener("click", () => run("Today list loaded", loadVisitors));

  el("saveAmenityTypeBtn").addEventListener("click", () => run("Amenity type saved", saveAmenityType));
  el("saveAmenityBtn").addEventListener("click", () => run("Amenity saved", saveAmenity));
  el("mapAmenityBtn").addEventListener("click", () => run("Resident linked", mapAmenity));
  el("loadAmenitiesBtn").addEventListener("click", () => run("Amenity list loaded", loadAmenities));
  el("refreshSummaryBtn").addEventListener("click", () => run("Summary updated", loadSummary));

  el("searchResidents")?.addEventListener("input", renderResidentsFiltered);
  el("searchStaff")?.addEventListener("input", renderStaffFiltered);
  el("searchVisitors")?.addEventListener("input", renderVisitorsFiltered);
  el("searchAmenities")?.addEventListener("input", renderAmenitiesFiltered);

  el("confirmCancelBtn")?.addEventListener("click", () => closeConfirm(false));
  el("confirmOkBtn")?.addEventListener("click", () => closeConfirm(true));

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (!target.classList.contains("row-delete")) return;

    const type = target.dataset.type;
    const id = target.dataset.id;
    run("Delete", () => handleRowDelete(type, id));
  });

  document.querySelectorAll(".step-btn").forEach((button) => {
    button.addEventListener("click", () => activateStep(button.dataset.step));
  });
}

async function bootstrap() {
  const ok = await ensureLoggedIn();
  if (!ok) return;
  bindEvents();
  await refreshSessionUI();
  await Promise.allSettled([loadSummary(), loadResidents(), loadStaff(), loadVisitors(), loadAmenities()]);
}

bootstrap();
