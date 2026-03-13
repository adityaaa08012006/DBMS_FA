const supabaseUrl = window.SUPABASE_URL;
const supabaseAnonKey = window.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  alert("Missing Supabase config in config.js");
  throw new Error("Missing Supabase config");
}

const client = supabase.createClient(supabaseUrl, supabaseAnonKey);
const el = (id) => document.getElementById(id);

const toastEl = el("toast");
let toastTimer;

function toast(message, isError = false) {
  toastEl.textContent = message;
  toastEl.style.background = isError ? "#b42318" : "#111827";
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2500);
}

async function run(label, fn) {
  try {
    await fn();
    toast(`${label} success`);
  } catch (err) {
    console.error(err);
    toast(`${label} failed: ${err.message}`, true);
  }
}

async function redirectIfLoggedIn() {
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (data.session) {
    window.location.href = "./index.html";
  }
}

async function signIn() {
  const email = el("authEmail").value.trim();
  const password = el("authPassword").value;
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw error;
  window.location.href = "./index.html";
}

function bindEvents() {
  el("signInBtn").addEventListener("click", () => run("Login", signIn));
}

async function bootstrap() {
  bindEvents();
  await redirectIfLoggedIn();
}

bootstrap();
